const TOKEN_KEY = "moviemint_token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function errorMessage(body, status) {
  if (!body || body.detail === undefined) return `Request failed (${status})`;
  if (typeof body.detail === "string") return body.detail;
  if (Array.isArray(body.detail)) {
    return body.detail.map((e) => `${e.loc.slice(1).join(".")}: ${e.msg}`).join("; ");
  }
  return `Request failed (${status})`;
}

export async function request(method, path, data) {
  const headers = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (data !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(path, {
    method,
    headers,
    body: data !== undefined ? JSON.stringify(data) : undefined,
  });

  if (res.status === 401 && token) clearToken();
  if (res.status === 204) return null;

  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, errorMessage(body, res.status));
  return body;
}

function query(params) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") qs.set(key, value);
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export const api = {
  register: (data) => request("POST", "/auth/register", data),
  login: (data) => request("POST", "/auth/login", data),
  me: () => request("GET", "/auth/me"),

  getUser: (id) => request("GET", `/users/${id}`),
  followUser: (id) => request("PUT", `/users/${id}/follow`),
  unfollowUser: (id) => request("DELETE", `/users/${id}/follow`),
  followers: (id) => request("GET", `/users/${id}/followers`),
  following: (id) => request("GET", `/users/${id}/following`),
  feed: (before) => request("GET", `/me/feed${query({ before })}`),
  friends: () => request("GET", "/me/friends"),
  suggestedUsers: () => request("GET", "/me/suggested-users"),
  updateMe: (data) => request("PATCH", "/me", data),
  deleteMe: () => request("DELETE", "/me"),

  listMovies: (params = {}) => request("GET", `/movies${query(params)}`),
  randomMovie: (genre) => request("GET", `/movies/random${query({ genre })}`),
  getMovie: (id) => request("GET", `/movies/${id}`),
  createMovie: (data) => request("POST", "/movies", data),
  updateMovie: (id, data) => request("PATCH", `/movies/${id}`, data),
  deleteMovie: (id) => request("DELETE", `/movies/${id}`),

  listReviews: (movieId) => request("GET", `/movies/${movieId}/reviews`),
  createReview: (movieId, data) => request("POST", `/movies/${movieId}/reviews`, data),
  updateReview: (id, data) => request("PATCH", `/reviews/${id}`, data),
  deleteReview: (id) => request("DELETE", `/reviews/${id}`),
  likeReview: (id) => request("PUT", `/reviews/${id}/like`),
  unlikeReview: (id) => request("DELETE", `/reviews/${id}/like`),
  listComments: (id) => request("GET", `/reviews/${id}/comments`),
  addComment: (id, text) => request("POST", `/reviews/${id}/comments`, { text }),
  deleteComment: (id) => request("DELETE", `/comments/${id}`),
  report: (data) => request("POST", "/reports", data),

  related: (movieId) => request("GET", `/movies/${movieId}/related`),
  ratingHistogram: (movieId) => request("GET", `/movies/${movieId}/ratings`),
  collections: () => request("GET", "/collections"),
  getCollection: (id) => request("GET", `/collections/${id}`),
  calendar: (month) => request("GET", `/calendar${query({ month })}`),
  tonight: (params = {}, { ai = false } = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      for (const item of [].concat(v ?? [])) if (item !== "" && item !== null && item !== false) qs.append(k, item);
    }
    const s = qs.toString();
    return request("GET", `/tonight${ai ? "/ai" : ""}${s ? `?${s}` : ""}`);
  },
  taste: () => request("GET", "/me/taste"),
  refreshTaste: (lang) => request("POST", `/me/taste/refresh${query({ lang })}`),
  saveTasteQuiz: (answers) => request("PUT", "/me/taste/quiz", answers),
  diary: (params = {}) => request("GET", `/me/diary${query(params)}`),
  addDiary: (data) => request("POST", "/me/diary", data),
  updateDiary: (id, data) => request("PATCH", `/me/diary/${id}`, data),
  deleteDiary: (id) => request("DELETE", `/me/diary/${id}`),

  listWatchlist: (status) => request("GET", `/me/watchlist${query({ status })}`),
  addToWatchlist: (movieId, status = "planned") =>
    request("POST", "/me/watchlist", { movie_id: movieId, status }),
  updateWatchlist: (movieId, status) => request("PATCH", `/me/watchlist/${movieId}`, { status }),
  removeFromWatchlist: (movieId) => request("DELETE", `/me/watchlist/${movieId}`),

  home: () => request("GET", "/home"),
  genres: () => request("GET", "/genres"),
  trending: (params = {}) => request("GET", `/movies/trending${query(params)}`),
  watching: (ids) => (ids.length ? request("GET", `/movies/watching${query({ ids: ids.join(",") })}`) : Promise.resolve([])),
  search: (q) => request("GET", `/search${query({ q })}`),
  recommendations: (limit = 20) => request("GET", `/me/recommendations${query({ limit })}`),
  getSettings: () => request("GET", "/me/settings"),
  updateSettings: (data) => request("PATCH", "/me/settings", data),
  changePassword: (data) => request("POST", "/me/password", data),

  levels: () => request("GET", "/levels"),
  leaderboard: (limit = 50) => request("GET", `/users/leaderboard${query({ limit })}`),
  myXp: () => request("GET", "/me/xp"),

  movieCredits: (movieId) => request("GET", `/movies/${movieId}/credits`),
  getPerson: (id) => request("GET", `/people/${id}`),

  whereToWatch: (movieId, region) => request("GET", `/movies/${movieId}/watch${query({ region })}`),
  addDub: (movieId, data) => request("POST", `/movies/${movieId}/dubs`, data),
  deleteDub: (id) => request("DELETE", `/dubs/${id}`),
  listStudios: (q) => request("GET", `/studios${query({ q })}`),
  getStudio: (id) => request("GET", `/studios/${id}`),
  createStudio: (data) => request("POST", "/studios", data),

  listPlaylists: (params = {}) => request("GET", `/playlists${query(params)}`),
  myPlaylists: () => request("GET", "/me/playlists"),
  userPlaylists: (userId) => request("GET", `/users/${userId}/playlists`),
  moviePlaylists: (movieId) => request("GET", `/movies/${movieId}/playlists`),
  getPlaylist: (id) => request("GET", `/playlists/${id}`),
  createPlaylist: (data) => request("POST", "/playlists", data),
  updatePlaylist: (id, data) => request("PATCH", `/playlists/${id}`, data),
  deletePlaylist: (id) => request("DELETE", `/playlists/${id}`),
  addPlaylistItem: (id, data) => request("POST", `/playlists/${id}/items`, data),
  updatePlaylistItem: (id, movieId, data) => request("PATCH", `/playlists/${id}/items/${movieId}`, data),
  removePlaylistItem: (id, movieId) => request("DELETE", `/playlists/${id}/items/${movieId}`),
  likePlaylist: (id) => request("PUT", `/playlists/${id}/like`),
  unlikePlaylist: (id) => request("DELETE", `/playlists/${id}/like`),

  listSeries: (params = {}) => request("GET", `/series${query(params)}`),
  getSeries: (id) => request("GET", `/series/${id}`),

  follow: (kind, id) => request("PUT", `/${kind}/${id}/follow`),
  unfollow: (kind, id) => request("DELETE", `/${kind}/${id}/follow`),
  myFollows: () => request("GET", "/me/follows"),
  suggestedPeople: () => request("GET", "/me/suggested-people"),

  notifications: (unread = false) => request("GET", `/me/notifications${query({ unread: unread || "" })}`),
  unreadCount: () => request("GET", "/me/notifications/unread-count"),
  readNotification: (id) => request("POST", `/me/notifications/${id}/read`),
  readAllNotifications: () => request("POST", "/me/notifications/read-all"),

  createSuggestion: (data) => request("POST", "/suggestions", data),
  mySuggestions: () => request("GET", "/me/suggestions"),

  admin: {
    tmdbSearch: (q) => request("GET", `/admin/tmdb/search${query({ q })}`),
    tmdbImportMovie: (tmdbId) => request("POST", "/admin/tmdb/movies", { tmdb_id: tmdbId }),
    tmdbImportList: (name, pages) => request("POST", "/admin/tmdb/lists", { name, pages }),
    tmdbSearchSeries: (q) => request("GET", `/admin/tmdb/series/search${query({ q })}`),
    tmdbImportSeries: (tmdbId) => request("POST", "/admin/tmdb/series", { tmdb_id: tmdbId }),
    suggestions: (status) => request("GET", `/admin/suggestions${query({ status })}`),
    approveSuggestion: (id, genre) =>
      request("POST", `/admin/suggestions/${id}/approve`, genre ? { genre } : undefined),
    rejectSuggestion: (id) => request("POST", `/admin/suggestions/${id}/reject`),
    runDaily: () => request("POST", "/admin/jobs/daily"),
    securityOverview: () => request("GET", "/admin/security/overview"),
    securityEvents: (params = {}) => request("GET", `/admin/security/events${query(params)}`),
    lockouts: () => request("GET", "/admin/security/lockouts"),
    unlock: (kind, value) => request("POST", "/admin/security/unlock", { kind, value }),
    users: (params = {}) => request("GET", `/admin/users${query(params)}`),
    setRole: (id, role) => request("PATCH", `/admin/users/${id}/role`, { role }),
    ban: (id, reason) => request("POST", `/admin/users/${id}/ban`, { reason }),
    unban: (id) => request("POST", `/admin/users/${id}/unban`),
    forceLogout: (id) => request("POST", `/admin/users/${id}/logout`),
    deleteUser: (id) => request("DELETE", `/admin/users/${id}`),
    reports: (params = {}) => request("GET", `/admin/reports${query(params)}`),
    resolveReport: (id, action, reason = "") => request("POST", `/admin/reports/${id}/resolve`, { action, reason }),
  },
};
