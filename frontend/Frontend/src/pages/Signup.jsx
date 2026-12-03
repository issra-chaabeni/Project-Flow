
import { useState } from "react";
import { useAuth } from "../context/useAuth";
import {
  User,
  Mail,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";
import ThemeToggle from "../compenents/ThemeToggle";

export default function Signup({ onLogin, theme, onToggleTheme }) {
  const { register } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");

    if (!name || !email || !password || !confirmPassword) {
      setError("Veuillez remplir tous les champs.");
      return;
    }

    if (password.length < 10) {
      setError("Le mot de passe doit contenir au moins 10 caractères.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setSubmitting(true);
    try {
      await register(name, email, password);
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

      <div className="login-card signup-card">
        <img className="login-wordmark" src="/projectflow-logo-fr.svg" alt="ProjectFlow — Planifiez clairement. Avancez ensemble." />

        <p className="login-subtitle">
          Rejoignez votre espace de travail.
        </p>

        <h2>Créer un compte</h2>

        <p className="login-description">
          Remplissez les informations pour vous inscrire.
        </p>

        <form onSubmit={handleSubmit}>
          <label>Nom complet</label>

          <div className="login-input">
            <User size={18} />
            <input
              type="text"
              placeholder="Votre nom complet"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>

          <label>Adresse email</label>

          <div className="login-input">
            <Mail size={18} />
            <input
              type="email"
              placeholder="exemple@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <label>Mot de passe</label>

          <div className="login-input">
            <LockKeyhole size={18} />
            <input
              type="password"
              placeholder="Minimum 10 caractères"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          <label>Confirmer le mot de passe</label>

          <div className="login-input">
            <LockKeyhole size={18} />
            <input
              type="password"
              placeholder="Confirmez votre mot de passe"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          {error && <p className="error-message">{error}</p>}
          <button className="login-button" type="submit" disabled={submitting}>
            {submitting ? "Création…" : "Créer mon compte"}
            <ArrowRight size={18} />
          </button>
        </form>

        <div className="signup-link">
          <span>Vous avez déjà un compte ?</span>
          <button type="button" onClick={onLogin}>
            Se connecter
            <ArrowRight size={16} />
          </button>
        </div>

        <p className="login-footer">
          ProjectFlow © 2026 — Gestion de projets
        </p>
      </div>
    </div>
  );
}
