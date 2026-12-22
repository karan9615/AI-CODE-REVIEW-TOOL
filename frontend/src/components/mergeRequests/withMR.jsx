import React, { useEffect } from "react";
import { useParams } from "react-router-dom";
import { LoadError } from "../common/ScreenMessage";
import { Loading } from "../ui/Spinner";
import { useProject } from "../projects/ProjectLayout";
import { useResource } from "../../hooks/useResource";
import { paths } from "../../utils/paths";
import { keys } from "../../utils/store";

/** Gives a screen the merge request named in the URL. */
export const withMR = (Screen) =>
  function WithMR() {
    const project = useProject();
    const { mrIid } = useParams();
    const {
      data: mr,
      error,
      retry,
    } = useResource(keys.mr(project.id, mrIid), `/projects/${project.id}/merge-requests/${mrIid}`);

    // Notice commits that were pushed while the user was in another tab
    useEffect(() => {
      const onVisible = () => document.visibilityState === "visible" && retry();
      document.addEventListener("visibilitychange", onVisible);
      return () => document.removeEventListener("visibilitychange", onVisible);
    }, [retry]);

    if (error) {
      return (
        <LoadError
          what="merge request"
          error={error}
          onRetry={retry}
          backTo={paths.mrs(project.id)}
          backLabel="All merge requests"
        />
      );
    }
    if (!mr) return <Loading>Opening the merge request</Loading>;
    return <Screen key={mr.iid} project={project} mr={mr} />;
  };
