import { loader } from '@monaco-editor/react';

// Serve pre-built Monaco assets locally from /monaco/vs so the editor
// loads instantaneously without relying on external CDNs.
loader.config({
  paths: {
    vs: '/monaco/vs',
  },
});
