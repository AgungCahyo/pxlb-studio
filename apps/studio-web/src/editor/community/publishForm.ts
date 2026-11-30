/** Cover upload only. The editable document stays in IndexedDB. */
export function buildPublishForm(input: {
  title: string
  caption: string
  projectId: string
  epoch: number
  png: Blob
}): FormData {
  const body = new FormData()
  body.set('title', input.title)
  body.set('caption', input.caption)
  body.set('projectId', input.projectId)
  body.set('epoch', String(input.epoch))
  body.set('cover', input.png, 'cover.png')
  return body
}
