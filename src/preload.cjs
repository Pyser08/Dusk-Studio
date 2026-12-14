const { contextBridge, ipcRenderer: i } = require("electron");
contextBridge.exposeInMainWorld("duskHost", {
  get: (k) => i.invoke("kv:get", k), set: (k, v) => i.invoke("kv:set", k, v), del: (k) => i.invoke("kv:del", k), keys: (p) => i.invoke("kv:keys", p),
  loadSecrets: () => i.invoke("secret:load"), saveSecrets: (o) => i.invoke("secret:save", o),
});
contextBridge.exposeInMainWorld("duskCli", { abort: (id) => i.invoke("proxy:abort", id), runtime: () => i.invoke("cli:runtime"), state: () => i.invoke("cli:state"), test: (kind, model) => i.invoke("cli:test", kind, model), copilotLogin: () => i.invoke("copilot:login-start"), copilotPoll: (code) => i.invoke("copilot:login-poll", code) });
contextBridge.exposeInMainWorld("duskUpdate", { check: () => i.invoke("upd:check"), install: () => i.invoke("upd:install"), auto: () => i.invoke("upd:auto"), onProgress: (f) => i.on("upd:progress", (_e, p) => f(p)) });
contextBridge.exposeInMainWorld("duskComfy", { status: () => i.invoke("comfy:status"), install: () => i.invoke("comfy:install"), start: () => i.invoke("comfy:start"), stop: () => i.invoke("comfy:stop"), tail: (n) => i.invoke("comfy:tail", n), api: (m, p, b) => i.invoke("comfy:api", m, p, b), setLlmBase64: (v) => i.invoke("comfy:llm-base64", v), setLlmRisu64: (v) => i.invoke("comfy:llm-risu64", v), bytes: (p) => i.invoke("comfy:bytes", p), pickDir: () => i.invoke("comfy:pick-dir"), checkDir: (d) => i.invoke("comfy:check-dir", d), setDir: (d, how) => i.invoke("comfy:set-dir", d, how), onLog: (f) => i.on("comfy:log", (_e, m) => f(m)) });
