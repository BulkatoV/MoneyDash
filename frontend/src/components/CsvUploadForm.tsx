import { useState } from 'react'
import { useNavigate } from 'react-router'

import { requestApi, RequestError } from '../api'
import { StatusMessage } from './StatusMessage'

import type { ImportResponse } from '@moneydash/shared'
import type { ChangeEvent, FormEvent, JSX } from 'react'

export function CsvUploadForm(): JSX.Element {
  const [file, setFile] = useState<File>()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  function selectFile(event: ChangeEvent<HTMLInputElement>): void {
    setFile(event.currentTarget.files?.[0])
    setError('')
  }

  async function uploadFile(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()

    if (!file || uploading) return

    setError('')
    setUploading(true)

    try {
      const { importId } = await requestApi<ImportResponse>('/api/imports', {
        method: 'POST',
        headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        body: file
      })

      await navigate(`/dashboard/${encodeURIComponent(importId)}`)
    } catch (reason) {
      setError(reason instanceof RequestError ? reason.message : 'Не удалось загрузить CSV. Проверьте, запущен ли сервер')
    } finally {
      setUploading(false)
    }
  }

  return (
    <form className="upload-form" onSubmit={uploadFile}>
      <label className="field-label" htmlFor="csv-file">Файл с операциями</label>
      <input id="csv-file" type="file" accept=".csv,text/csv" onChange={selectFile} aria-describedby="csv-note" disabled={uploading} />
      <p id="csv-note" className="muted">CSV в UTF-8 с запятой в качестве разделителя.</p>
      {file && <StatusMessage>Выбран файл «{file.name}».</StatusMessage>}
      {error && <StatusMessage error>{error}</StatusMessage>}
      <button className="action" type="submit" disabled={!file || uploading}>{uploading ? 'Загрузка…' : 'Загрузить CSV'}</button>
    </form>
  )
}
