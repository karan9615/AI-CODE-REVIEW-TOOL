import { client } from "./gitlabClient.js";
import { isPrivateFile } from "../review/privacy.js";

export const getProjects = async (auth, options = {}) => {
  const { page = 1, perPage = 20, search = "" } = options;
  const api = client(auth);

  const response = await api.get("/projects", {
    params: {
      membership: true,
      archived: false,
      order_by: "updated_at",
      sort: "desc",
      per_page: perPage,
      page,
      search,
    },
  });

  return {
    data: response.data,
    pagination: {
      nextPage: response.headers["x-next-page"],
      total: response.headers["x-total"],
      totalPages: response.headers["x-total-pages"],
    },
  };
};

export const getProject = async (auth, projectId) =>
  (await client(auth).get(`/projects/${projectId}`)).data;

export const getBranches = async (auth, projectId, options = {}) => {
  const { page = 1, search = "" } = options;
  const params = {
    per_page: 20,
    page,
    sort: "updated_desc",
  };

  if (search) {
    params.search = search;
  }

  const response = await client(auth).get(
    `/projects/${projectId}/repository/branches`,
    { params },
  );

  return {
    data: response.data,
    pagination: {
      nextPage: response.headers["x-next-page"],
      total: response.headers["x-total"],
      totalPages: response.headers["x-total-pages"],
    },
  };
};

export const getProjectMembers = async (auth, projectId, search = "") => {
  const params = {
    per_page: 20, // Limit to 20 for dropdowns
  };
  if (search) params.search = search;

  const response = await client(auth).get(`/projects/${projectId}/users`, {
    params,
  });
  return response.data;
};

/** GitLab's own explanation of a failed request, when it gave one. */
export const errorMessage = (error) => {
  const message = error.response?.data?.message || error.response?.data?.error;
  if (!message) return error.message;
  if (typeof message === "string") return message;
  return Object.values(message).flat().join(". ");
};

export const createMR = async (auth, pid, payload) =>
  (await client(auth).post(`/projects/${pid}/merge_requests`, payload)).data;

export const getDiffs = async (auth, projectId, mrIid) =>
  (
    await client(auth).get(
      `/projects/${projectId}/merge_requests/${mrIid}/changes`,
    )
  ).data.changes;

export const comment = async (auth, pid, iid, body) =>
  client(auth).post(`/projects/${pid}/merge_requests/${iid}/notes`, { body });

/**
 * Get merge requests for a project
 * @param {Object} auth - { auth, url }, see gitlabClient.js
 * @param {string|number} projectId - Project ID
 * @param {object} options - Query options
 * @returns {Promise<Object>} - {data: MR objects, pagination}
 */
export const getMergeRequests = async (auth, projectId, options = {}) => {
  const {
    state = "opened", // opened, closed, merged, all
    scope = "all", // created_by_me, assigned_to_me, all
    page = 1,
    perPage = 20,
    search = "",
    iids,
    orderBy = "updated_at",
    sort = "desc",
  } = options;

  try {
    const response = await client(auth).get(
      `/projects/${projectId}/merge_requests`,
      {
        params: {
          state,
          scope,
          page,
          per_page: perPage,
          order_by: orderBy,
          sort,
          ...(search && { search }),
          ...(iids && { iids }),
        },
      },
    );

    return {
      data: response.data,
      pagination: { nextPage: response.headers["x-next-page"] },
    };
  } catch (error) {
    console.error("Failed to fetch merge requests:", error.message);
    throw error;
  }
};

/**
 * Open MRs matching a search. GitLab searches titles and descriptions only,
 * so "!42" looks up that MR by its number, and "42" does both.
 */
export const findMergeRequests = async (auth, projectId, { page = 1, search = "" } = {}) => {
  const [, exactOnly, number] = search.trim().match(/^(!?)(\d+)$/) || [];
  if (!number) return getMergeRequests(auth, projectId, { page, search: search.trim() });
  if (exactOnly) return getMergeRequests(auth, projectId, { iids: [number] });

  const [byText, byNumber] = await Promise.all([
    getMergeRequests(auth, projectId, { page, search: number }),
    Number(page) > 1 ? { data: [] } : getMergeRequests(auth, projectId, { iids: [number] }),
  ]);
  const exact = byNumber.data;
  return {
    data: [...exact, ...byText.data.filter((mr) => !exact.some((e) => e.iid === mr.iid))],
    pagination: byText.pagination,
  };
};

/**
 * Get MRs assigned to the authenticated user across all projects
 * @param {Object} auth - { auth, url }, see gitlabClient.js
 * @returns {Promise<Array>} - Array of MR objects
 */
export const getMyAssignedMRs = async (auth) => {
  try {
    const response = await client(auth).get("/merge_requests", {
      params: {
        scope: "assigned_to_me",
        state: "opened",
        per_page: 100,
        order_by: "updated_at",
        sort: "desc",
      },
    });

    return response.data;
  } catch (error) {
    console.error("Failed to fetch assigned MRs:", error.message);
    throw error;
  }
};

/**
 * Create an inline comment (discussion) on a GitLab Merge Request
 * @param {Object} auth - { auth, url }, see gitlabClient.js
 * @param {string|number} projectId - GitLab project ID
 * @param {string|number} mrIid - Merge Request IID
 * @param {object} payload - { body, position }, see toPosition() in lineMapper.js
 * @returns {Promise<object>} - GitLab API response
 */
export const createInlineComment = async (auth, projectId, mrIid, { body, position }) => {
  try {
    const response = await client(auth).post(
      `/projects/${projectId}/merge_requests/${mrIid}/discussions`,
      { body, position },
    );
    return response.data;
  } catch (error) {
    throw new Error(`Failed to create inline comment: ${errorMessage(error)}`);
  }
};

export const updateMR = async (auth, projectId, iid, payload) =>
  client(auth).put(`/projects/${projectId}/merge_requests/${iid}`, payload);

export const compareBranches = async (auth, projectId, from, to) => {
  const data = await client(auth).get(
    `/projects/${projectId}/repository/compare`,
    {
      // Compare from the merge base, which is what the MR itself will show
      params: { from, to, straight: false },
    },
  );
  return data.data.diffs;
};

/** What differs between two commits, also when one does not lead to the other (after a rebase). */
export const compareCommits = async (auth, projectId, from, to) =>
  (await client(auth).get(`/projects/${projectId}/repository/compare`, { params: { from, to, straight: true } })).data;

export const getMRDetails = async (auth, projectId, mrIid) =>
  (await client(auth).get(`/projects/${projectId}/merge_requests/${mrIid}`))
    .data;

export const getMRDiscussions = async (auth, projectId, mrIid) => {
  const discussions = [];
  let page = 1;

  while (page) {
    const response = await client(auth).get(
      `/projects/${projectId}/merge_requests/${mrIid}/discussions`,
      { params: { per_page: 100, page } },
    );
    discussions.push(...response.data);
    page = Number(response.headers["x-next-page"]) || null;
  }

  return discussions;
};

export const getDiffRefsWithRetry = async (
  auth,
  projectId,
  iid,
  retries = 5,
  delayMs = 1000,
) => {
  for (let i = 0; i < retries; i++) {
    try {
      const mr = await getMRDetails(auth, projectId, iid);

      if (mr.diff_refs?.base_sha && mr.diff_refs?.head_sha) {
        return {
          base_sha: mr.diff_refs.base_sha,
          head_sha: mr.diff_refs.head_sha,
          start_sha: mr.diff_refs.start_sha || mr.diff_refs.base_sha,
        };
      }

      console.log(
        `Retry ${i + 1}/${retries}: diff_refs not ready for MR #${iid}`,
      );
    } catch (error) {
      console.error(
        `Error fetching MR details on retry ${i + 1}:`,
        error.message,
      );
    }

    await new Promise((r) => setTimeout(r, delayMs * Math.pow(2, i)));
  }

  return null;
};

/**
 * List files in the repository
 * @param {Object} auth - { auth, url }, see gitlabClient.js
 * @param {string|number} projectId - Project ID
 * @param {object} options - { ref, path, recursive }
 */
/**
 * List all files in the repository tree recursively.
 * Handles GitLab's pagination by looping through pages until all files are fetched.
 * Supports a safety cap of 2000 files to prevent performance issues on massive repos.
 */
export const listRepositoryFiles = async (auth, projectId, options = {}) => {
  const { ref = "main", path = "", recursive = true } = options;
  const allFiles = [];
  let page = 1;
  const perPage = 100;
  const maxFiles = 2000; // Safety cap

  try {
    while (allFiles.length < maxFiles) {
      const response = await client(auth).get(
        `/projects/${projectId}/repository/tree`,
        {
          params: {
            ref,
            path,
            recursive,
            per_page: perPage,
            page: page,
          },
        },
      );

      const files = response.data;
      if (!files || files.length === 0) break;

      allFiles.push(...files);
      
      // If we got fewer than perPage, we've reached the end
      if (files.length < perPage) break;
      
      page++;
    }
    
    return allFiles;
  } catch (error) {
    console.error(`❌ Failed to list repository files: ${error.message}`);
    return [];
  }
};

/**
 * Get raw file content from the repository
 * @param {Object} auth - { auth, url }, see gitlabClient.js
 * @param {string|number} projectId - Project ID
 * @param {string} filePath - Path to the file
 * @param {string} ref - Branch/Commit reference
 */
export const getRepositoryFile = async (auth, projectId, filePath, ref = "main") => {
  // These files are only read to give the AI context
  if (isPrivateFile(filePath)) return null;
  try {
    const encodedPath = encodeURIComponent(filePath);
    const response = await client(auth).get(
      `/projects/${projectId}/repository/files/${encodedPath}/raw`,
      {
        params: { ref },
      },
    );
    return response.data;
  } catch (error) {
    return null;
  }
};
