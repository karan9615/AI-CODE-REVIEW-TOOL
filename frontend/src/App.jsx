import React, { useCallback, useEffect, useState } from "react";
import { LoginView } from "./components/auth/LoginView";
import { ProjectSelector } from "./components/projects/ProjectSelector";
import { MainApp } from "./components/layout/MainApp";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { Loading } from "./components/ui/Spinner";
import { ThemeProvider } from "./context/ThemeContext";
import { ModelsProvider, useModels } from "./context/ModelsContext";
import { ToastProvider } from "./context/ToastContext";
import { useAuth } from "./hooks/useAuth";
import { useProjects } from "./hooks/useProjects";

function AppContent() {
  const { isAuthenticated, checking, loading, error, login, logout } = useAuth();
  const { loadModels } = useModels();
  const [project, setProject] = useState(null);
  const [view, setView] = useState("review");

  const handleLogout = useCallback(async () => {
    await logout();
    try {
      sessionStorage.clear(); // Unposted reviews contain source code
    } catch {
      // Nothing was stored
    }
    window.location.href = "/";
  }, [logout]);

  const projects = useProjects(isAuthenticated, handleLogout);

  useEffect(() => {
    if (isAuthenticated) loadModels();
  }, [isAuthenticated, loadModels]);

  if (checking) {
    return (
      <main className="mx-auto max-w-5xl px-6">
        <Loading>Checking your session</Loading>
      </main>
    );
  }

  if (!isAuthenticated) return <LoginView loading={loading} error={error} onLogin={login} />;

  if (!project) {
    return (
      <ProjectSelector
        projects={projects.projects}
        loading={projects.loading}
        error={projects.error}
        hasMore={projects.hasMore}
        onSearch={projects.handleSearch}
        onLoadMore={projects.handleLoadMore}
        setProject={setProject}
        logout={handleLogout}
      />
    );
  }

  return (
    <MainApp
      key={project.id}
      project={project}
      view={view}
      setView={setView}
      onBack={() => setProject(null)}
      logout={handleLogout}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <ModelsProvider>
            <AppContent />
          </ModelsProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
