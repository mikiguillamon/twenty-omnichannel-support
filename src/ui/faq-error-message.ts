import { t } from 'twenty-sdk/front-component';
export function faqErrorMessage(error: unknown): string {
  const status = error && typeof error === 'object' && 'status' in error
    ? (error as { status?: unknown }).status : null;
  if (status === 401 || status === 403) return t('You don’t have permission to perform this operation in Twenty.');
  if (error instanceof Error) {
    if (error.message === 'DISABLED_CATEGORY') return t('This category is inactive.');
    if (error.message === 'AMBIGUOUS_CATEGORY') return t('Several categories match. Select one from the list.');
    if (error.message === 'UNKNOWN_CATEGORY') return t('Category unavailable');
    if (['INVALID_CATEGORY','TOO_MANY_CATEGORIES'].includes(error.message)) return t('Use up to 30 categories with 1 to 120 characters each.');
    if (error.message === 'FAQ_ALREADY_RESOLVED') return t('This question has already been handled.');
    if (error.message === 'QUESTION_ANSWER_REQUIRED') return t('Both the question and answer are required.');
    if (error.message === 'FAQ_TOO_LONG') return t('The content exceeds the character limit.');
    if (error.message === 'INVALID_FAQ_URL') return t('The reference must be an HTTPS URL.');
    if (error.message === 'INVALID_FAQ_TAG' || error.message === 'TOO_MANY_FAQ_TAGS')
      return t('Check the tags. You can add up to 30 values, with up to 64 characters per tag.');
    if (error.message === 'REST_TOO_MANY_RECORDS')
      return t('There are too many records for this view. Use the native Twenty table.');
  }
  return t('Twenty could not complete the operation. Check your permissions and try again.');
}
