/** What can go wrong when WorkNest reads GitHub, in the words the user sees. Client-safe. */
export const GITHUB_PROBLEMS = {
  expired: "GitHub no longer accepts this token. It has expired or was deleted.",
  unreadable: "The saved token can’t be read any more.",
  rate: "GitHub asked WorkNest to slow down. Try again in a minute.",
  owner: "GitHub can’t find this account, or the token isn’t allowed to see it.",
  offline: "GitHub didn’t answer. Try again in a moment.",
} as const;

export type GithubProblem = keyof typeof GITHUB_PROBLEMS;

/** Only a new token fixes these; the others pass by themselves. */
export const needsNewToken = (problem: GithubProblem | null) => problem === "expired" || problem === "unreadable" || problem === "owner";
