export const paths = {
  projects: "/projects",
  mrs: (projectId) => `/projects/${projectId}/merge-requests`,
  review: (projectId, mrIid) => `/projects/${projectId}/merge-requests/${mrIid}/review`,
  rewrite: (projectId, mrIid) => `/projects/${projectId}/merge-requests/${mrIid}/description`,
  create: (projectId) => `/projects/${projectId}/new`,
  createContent: (projectId) => `/projects/${projectId}/new/description`,
};
