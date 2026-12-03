-- Schéma PERN initial. Compatible PostgreSQL 13+ (UUID genéré nativement).
BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
  role TEXT NOT NULL CHECK (role IN ('admin', 'project_manager', 'employee')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_casefold_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 160),
  description TEXT,
  start_date DATE,
  end_date DATE,
  status TEXT NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'completed', 'on_hold')),
  manager_id UUID REFERENCES users(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT projects_valid_dates CHECK (start_date IS NULL OR end_date IS NULL OR end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS project_members (
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  added_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 200),
  description TEXT,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE RESTRICT,
  assigned_to UUID,
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed')),
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT tasks_assignee_must_be_project_member
    FOREIGN KEY (project_id, assigned_to)
    REFERENCES project_members(project_id, user_id)
    ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS users_role_active_idx ON users(role, is_active);
CREATE INDEX IF NOT EXISTS auth_sessions_user_expiry_idx ON auth_sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS projects_manager_status_idx ON projects(manager_id, status);
CREATE INDEX IF NOT EXISTS projects_created_by_idx ON projects(created_by);
CREATE INDEX IF NOT EXISTS projects_name_search_idx ON projects USING gin (to_tsvector('simple', name));
CREATE INDEX IF NOT EXISTS project_members_user_idx ON project_members(user_id, project_id);
CREATE INDEX IF NOT EXISTS tasks_project_status_idx ON tasks(project_id, status);
CREATE INDEX IF NOT EXISTS tasks_assignee_status_idx ON tasks(assigned_to, status);
CREATE INDEX IF NOT EXISTS tasks_due_date_open_idx ON tasks(due_date) WHERE status <> 'completed';
CREATE INDEX IF NOT EXISTS tasks_priority_idx ON tasks(priority);
CREATE INDEX IF NOT EXISTS tasks_title_search_idx ON tasks USING gin (to_tsvector('simple', title));

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS users_set_updated_at ON users;
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS projects_set_updated_at ON projects;
CREATE TRIGGER projects_set_updated_at BEFORE UPDATE ON projects FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS tasks_set_updated_at ON tasks;
CREATE TRIGGER tasks_set_updated_at BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE OR REPLACE FUNCTION validate_project_manager() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.manager_id IS NOT NULL THEN
    PERFORM 1 FROM users WHERE id = NEW.manager_id AND role = 'project_manager' AND is_active FOR SHARE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'manager_id must identify an active project manager' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS projects_validate_manager ON projects;
CREATE TRIGGER projects_validate_manager BEFORE INSERT OR UPDATE OF manager_id ON projects
FOR EACH ROW EXECUTE FUNCTION validate_project_manager();

CREATE OR REPLACE FUNCTION validate_project_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM users WHERE id = NEW.user_id AND role = 'employee' AND is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'project members must be active employees' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS project_members_validate_user ON project_members;
CREATE TRIGGER project_members_validate_user BEFORE INSERT OR UPDATE OF user_id ON project_members
FOR EACH ROW EXECUTE FUNCTION validate_project_member();

CREATE OR REPLACE FUNCTION validate_task_project_dates() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE project_start DATE; project_end DATE;
BEGIN
  SELECT start_date, end_date INTO project_start, project_end FROM projects WHERE id = NEW.project_id FOR SHARE;
  IF NEW.assigned_to IS NOT NULL THEN
    PERFORM 1 FROM project_members pm JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = NEW.project_id AND pm.user_id = NEW.assigned_to
      AND u.role = 'employee' AND u.is_active FOR SHARE OF u;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'task assignee must be an active project member' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.due_date IS NOT NULL AND project_start IS NOT NULL AND NEW.due_date < project_start THEN
    RAISE EXCEPTION 'task due_date is before the project start_date' USING ERRCODE = '23514';
  END IF;
  IF NEW.due_date IS NOT NULL AND project_end IS NOT NULL AND NEW.due_date > project_end THEN
    RAISE EXCEPTION 'task due_date is after the project end_date' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tasks_validate_project_dates ON tasks;
CREATE TRIGGER tasks_validate_project_dates BEFORE INSERT OR UPDATE OF project_id, due_date, assigned_to ON tasks
FOR EACH ROW EXECUTE FUNCTION validate_task_project_dates();

CREATE OR REPLACE FUNCTION validate_in_progress_assignee() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'in_progress' AND NEW.assigned_to IS NOT NULL THEN
    PERFORM 1 FROM project_members pm JOIN users u ON u.id = pm.user_id
    WHERE pm.project_id = NEW.project_id AND pm.user_id = NEW.assigned_to
      AND u.role = 'employee' AND u.is_active FOR SHARE OF u;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'an in-progress task must have an active employee assignee' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tasks_validate_in_progress_assignee ON tasks;
CREATE TRIGGER tasks_validate_in_progress_assignee BEFORE UPDATE OF status ON tasks
FOR EACH ROW EXECUTE FUNCTION validate_in_progress_assignee();

CREATE OR REPLACE FUNCTION validate_project_date_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM tasks t WHERE t.project_id = NEW.id AND t.due_date IS NOT NULL
      AND ((NEW.start_date IS NOT NULL AND t.due_date < NEW.start_date)
        OR (NEW.end_date IS NOT NULL AND t.due_date > NEW.end_date))
  ) THEN
    RAISE EXCEPTION 'project dates would invalidate one or more task due dates' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS projects_validate_task_dates ON projects;
CREATE TRIGGER projects_validate_task_dates BEFORE UPDATE OF start_date, end_date ON projects
FOR EACH ROW EXECUTE FUNCTION validate_project_date_change();

CREATE OR REPLACE FUNCTION protect_user_role_and_deactivation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.role = 'admin' AND OLD.is_active
     AND (NEW.role <> 'admin' OR NOT NEW.is_active)
  THEN
    PERFORM pg_advisory_xact_lock(hashtext('plateforme-gestion-active-admin'));
    IF (SELECT count(*) FROM users WHERE role = 'admin' AND is_active = true) <= 1 THEN
      RAISE EXCEPTION 'at least one active administrator must remain' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF OLD.role = 'employee' AND EXISTS (SELECT 1 FROM project_members WHERE user_id = OLD.id)
       AND NEW.role <> 'employee' THEN
      RAISE EXCEPTION 'remove the employee from projects before changing role' USING ERRCODE = '23514';
    END IF;
    IF OLD.role = 'project_manager' AND EXISTS (SELECT 1 FROM projects WHERE manager_id = OLD.id)
       AND NEW.role <> 'project_manager' THEN
      RAISE EXCEPTION 'reassign managed projects before changing role' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF OLD.is_active AND NOT NEW.is_active AND EXISTS (
    SELECT 1 FROM tasks WHERE assigned_to = OLD.id AND status = 'in_progress'
  ) THEN
    RAISE EXCEPTION 'reassign or complete in-progress tasks before deactivation' USING ERRCODE = '23514';
  END IF;
  IF OLD.is_active AND NOT NEW.is_active AND OLD.role = 'project_manager' AND EXISTS (
    SELECT 1 FROM projects WHERE manager_id = OLD.id
  ) THEN
    RAISE EXCEPTION 'reassign managed projects before deactivation' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS users_protect_role_deactivation ON users;
CREATE TRIGGER users_protect_role_deactivation BEFORE UPDATE OF role, is_active ON users
FOR EACH ROW EXECUTE FUNCTION protect_user_role_and_deactivation();

COMMIT;
