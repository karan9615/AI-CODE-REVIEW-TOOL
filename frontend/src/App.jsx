import React, { useCallback, useEffect, useState } from "react";
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration } from "react-router-dom";
import { Alert } from "./components/common/Alert";
import { ErrorBoundary, RouteError } from "./components/common/ErrorBoundary";
import { LoginView } from "./components/auth/LoginView";
import { Accuracy } from "./components/projects/Accuracy";
import { ProjectLayout } from "./components/projects/ProjectLayout";
import { ProjectList } from "./components/projects/ProjectList";
import { CreateBranches } from "./components/mergeRequests/CreateBranches";
import { CreateContent } from "./components/mergeRequests/CreateContent";
import { MRList } from "./components/mergeRequests/MRList";
import { withMR } from "./components/mergeRequests/withMR";
import { RewriteSession } from "./components/mergeRequests/RewriteSession";
import { ReviewSession } from "./components/review/ReviewSession";
import { Button } from "./components/ui/Button";
import { Loading } from "./components/ui/Spinner";
import { ThemeProvider } from "./context/ThemeContext";
import { ModelsProvider, useModels } from "./context/ModelsContext";
import { ReviewRequestsProvider } from "./context/ReviewRequestsContext";
import { ToastProvider } from "./context/ToastContext";
import { useAuth } from "./hooks/useAuth";
import { paths } from "./utils/paths";
import { clearStore } from "./utils/store";

/** Free hosting stops the server when nobody uses it, so the first answer can take a minute. */
function CheckingSession() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return <Loading>{slow ? "The server is waking up. This can take a minute" : "Checking your session"}</Loading>;
}

/** Signs the user in first, then shows whatever screen the URL asks for. */
function Root() {
  const { status, loading, error, gitlabUrls, check, login, logout } = useAuth();
  const { loadModels } = useModels();

  const handleLogout = useCallback(async () => {
    await logout();
    clearStore();
    window.location.replace("/");
  }, [logout]);

  useEffect(() => {
    if (status === "signedIn") loadModels();
  }, [status, loadModels]);

  if (status === "checking") return <CheckingSession />;

  if (status === "offline") {
    return (
      <main className="mx-auto max-w-lg px-6 py-24">
        <Alert
          action={
            <Button variant="secondary" size="sm" onClick={check}>
              Try again
            </Button>
          }
        >
          {error}
        </Alert>
      </main>
    );
  }

  if (status === "signedOut")
    return <LoginView loading={loading} error={error} gitlabUrls={gitlabUrls} onLogin={login} />;

  return (
    <ReviewRequestsProvider>
      <Outlet context={{ onLogout: handleLogout }} />
      <ScrollRestoration />
    </ReviewRequestsProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { path: "/projects", element: <ProjectList /> },
      {
        path: "/projects/:projectId",
        element: <ProjectLayout />,
        children: [
          { index: true, element: <Navigate to="merge-requests" replace /> },
          { path: "merge-requests", element: <MRList /> },
          { path: "merge-requests/:mrIid/review", Component: withMR(ReviewSession) },
          { path: "merge-requests/:mrIid/description", Component: withMR(RewriteSession) },
          { path: "accuracy", element: <Accuracy /> },
          { path: "new", element: <CreateBranches /> },
          { path: "new/description", element: <CreateContent /> },
        ],
      },
      { path: "*", element: <Navigate to={paths.projects} replace /> },
    ],
  },
]);

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <ModelsProvider>
            <RouterProvider router={router} />
          </ModelsProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
