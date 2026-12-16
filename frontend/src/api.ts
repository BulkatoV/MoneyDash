import type { ApiError } from '@moneydash/shared'

export class RequestError extends Error {
  constructor(public readonly status: number, error: ApiError) {
    super(error.row === undefined ? error.message : `Строка ${error.row}: ${error.message}`)
  }
}

export async function requestApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options)

  if (!response.ok) {
    const error = response.headers.get('content-type')?.includes('application/json')
      ? await response.json() as ApiError
      : { message: 'Сервер временно недоступен. Повторите попытку' }

    throw new RequestError(response.status, error)
  }

  return await response.json() as T
}
