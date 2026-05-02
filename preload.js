const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  openFile:      ()                      => ipcRenderer.invoke('open-file'),
  openFolder:    ()                      => ipcRenderer.invoke('open-folder'),
  listFiles:     (folderPath)            => ipcRenderer.invoke('list-files', folderPath),
  readFile:      (filePath)              => ipcRenderer.invoke('read-file', filePath),
  saveFile:      (filePath, content)     => ipcRenderer.invoke('save-file', filePath, content),
  saveFileAs:    (defaultPath, content)  => ipcRenderer.invoke('save-file-as', defaultPath, content),
  openMediaFile:       ()                              => ipcRenderer.invoke('open-media-file'),
  copyFile:            (src, dest)                     => ipcRenderer.invoke('copy-file', src, dest),
  saveCompanionFile:   (deckPath, filename, content)   => ipcRenderer.invoke('save-companion-file', deckPath, filename, content),
  readCompanionFile:   (deckPath, filename)            => ipcRenderer.invoke('read-companion-file', deckPath, filename),
  callClaude:          (messages, systemPrompt)        => ipcRenderer.invoke('call-claude', messages, systemPrompt),
  transcribeAudio:     (base64Audio)                   => ipcRenderer.invoke('transcribe-audio', base64Audio),
});
