
import { useState } from "react";
import { useAuth } from "../context/useAuth";
import {
  LockKeyhole,
  Mail,
  ArrowRight,
  UserPlus
} from "lucide-react";
import ThemeToggle from "../compenents/ThemeToggle";

export default function Login({ onSignup, theme, onToggleTheme }) {
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!email || !password) {
      setError("Veuillez remplir tous les champs.");
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-page">
      <ThemeToggle theme={theme} onToggleTheme={onToggleTheme} floating />
      <div className="login-decoration decoration-one"></div>
      <div className="login-decoration decoration-two"></div>

      <div className="login-card">
        <img className="login-wordmark" src="/projectflow-logo-fr.svg" alt="ProjectFlow — Planifiez clairement. Avancez ensemble." />

        <p className="login-subtitle">
          Gérez vos projets, vos équipes et vos tâches depuis un même espace.
        </p>

        <h2>Bienvenue !</h2>

        <p className="login-description">
          Connectez-vous à votre espace de travail.
        </p>

        <form onSubmit={handleSubmit}>
          <label>Adresse email</label>

          <div className="login-input">
            <Mail size={18} />
          <input
              type="email"
              placeholder="exemple@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            required
            />
          </div>

          <label>Mot de passe</label>

          <div className="login-input">
            <LockKeyhole size={18} />
            <input
              type="password"
              placeholder="Votre mot de passe"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            />
          </div>

          {error && <p className="error-message">{error}</p>}

          <button className="login-button" type="submit" disabled={submitting}>
            {submitting ? "Connexion…" : "Se connecter"}
            <ArrowRight size={18} />
          </button>
        </form>

        <div className="signup-link">
          <span>Vous n'avez pas encore de compte ?</span>
          <button type="button" onClick={onSignup}>
            <UserPlus size={16} />
            Créer un compte
          </button>
        </div>

        <p className="login-footer">
          ProjectFlow © 2026 — Gestion de projets
        </p>
      </div>
    </div>
  );
}
