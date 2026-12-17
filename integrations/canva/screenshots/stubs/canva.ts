// Stand-ins for the Canva SDK so the real app renders outside the Canva editor for screenshots.
// Only the host calls are replaced; every component and string comes from the app and the App UI Kit.
const w = window as unknown as { __token: string | null };
export const auth = {
  initOauth: () => ({
    getAccessToken: async () => (w.__token ? { token: w.__token, scope: new Set(["mcp"]) } : null),
    requestAuthorization: async () => ({ status: "aborted" }),
    deauthorize: async () => undefined,
  }),
};
export const addElementAtPoint = async () => undefined;
export const addElementAtCursor = async () => undefined;
export const upload = async () => ({ ref: "ref", whenUploaded: async () => undefined });
export const requestOpenExternalUrl = async () => ({ status: "completed" });
export const useFeatureSupport = () => (fn: unknown) => fn === addElementAtPoint;
