import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router-dom";
import { ThemeProvider } from "./theme/ThemeProvider";
import { ThemeSwitch } from "./theme/ThemeSwitch";
import "./styles.css";
function Screen({ title }: { title: string }) {
  return (
    <main id="content" className="mx-auto max-w-4xl p-6">
      <h1 className="font-display text-3xl">{title}</h1>
      <p className="mt-4">
        Isolated architecture experiment. Ordering is unavailable here.
      </p>
    </main>
  );
}
function App() {
  return (
    <ThemeProvider>
      <a href="#content" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <header className="border-b border-cafe-border bg-cafe-paper">
        <nav
          aria-label="Main"
          className="mx-auto flex max-w-4xl flex-wrap items-center gap-5 p-4"
        >
          <Link to="/" aria-label="Caffeinawa home">
            <img
              src="/images/caffeinawa-logo.webp"
              alt="Caffeinawa"
              className="brand-logo h-16 w-24 object-contain"
            />
          </Link>
          <Link to="/menu/">Menu</Link>
          <Link to="/admin/">Admin</Link>
          <ThemeSwitch />
        </nav>
      </header>
      <Routes>
        <Route path="/" element={<Screen title="Caffeinawa" />} />
        <Route path="/menu/" element={<Screen title="Menu preview" />} />
        <Route path="/admin/" element={<Screen title="Admin preview" />} />
        <Route path="*" element={<Screen title="Page not found" />} />
      </Routes>
      <footer className="p-6 text-center text-cafe-muted">
        © 2024–2026 Caffeinawa. All rights reserved.
      </footer>
    </ThemeProvider>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
