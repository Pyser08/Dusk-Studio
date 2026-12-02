const { contextBridge, ipcRenderer: i } = require("electron");
contextBridge.exposeInMainWorld("duskHost", {
  get: (k) => i.invoke("kv:get", k), set: (k, v) => i.invoke("kv:set", k, v), del: (k) => i.invoke("kv:del", k), keys: (p) => i.invoke("kv:keys", p),
  loadSecrets: () => i.invoke("secret:load"), saveSecrets: (o) => i.invoke("secret:save", o),
});
