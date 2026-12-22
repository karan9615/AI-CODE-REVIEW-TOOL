import { useEffect } from "react";

const APP = "GitLab AI Review";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${APP}` : APP;
  }, [title]);
}
