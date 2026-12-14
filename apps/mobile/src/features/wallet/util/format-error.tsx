const CANCELLATION_CODES: Record<string, true> = {
  ERROR_ASSOCIATION_CANCELLED: true,
  'Session not established: Local association cancelled by user': true,
}
const CANCELLATION_MESSAGE =
  /cancellationexception|local association cancelled|session closed|cancelled by user|canceled by user/i

export function formatError(error: unknown) {
  const message = readMessage(error)

  if (CANCELLATION_CODES[readCode(error)] === true || CANCELLATION_MESSAGE.test(message)) {
    return 'The wallet canceled the request. Try again.'
  }

  return message
}

function readCode(error: unknown) {
  if (error !== null && typeof error === 'object' && 'code' in error) {
    return String(error.code)
  }

  return ''
}

function readMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message
  }
  if (error && typeof error === 'object' && 'message' in error) {
    return String(error.message)
  }
  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }
  return 'Unknown error occurred'
}
