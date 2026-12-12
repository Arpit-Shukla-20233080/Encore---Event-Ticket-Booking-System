export const pagesChanges =
  import.meta.env.MODE === 'pages' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('encore-data:' + new URL('.', document.baseURI).pathname)
    : null
