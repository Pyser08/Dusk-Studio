const { contextBridge, ipcRenderer: i } = require("electron");
contextBridge.exposeInMainWorld("duskHost", {
  get: (k) => i.invoke("kv:get", k), set: (k, v) => i.invoke("kv:set", k, v), del: (k) => i.invoke("kv:del", k), keys: (p) => i.invoke("kv:keys", p),
  loadSecrets: () => i.invoke("secret:load"), saveSecrets: (o) => i.invoke("secret:save", o),
});
contextBridge.exposeInMainWorld("duskMcp", {
  state: () => i.invoke("mcp:state"), set: (on, regen) => i.invoke("mcp:set", on, regen),
  onCall: (f) => i.on("mcp:call", (_e, m) => f(m)), reply: (id, result, error) => i.send("mcp:reply", { id, result, error }),
});
