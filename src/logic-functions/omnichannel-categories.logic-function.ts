import { defineLogicFunction } from 'twenty-sdk/define';
import { RestApiClient } from 'twenty-client-sdk/rest';
import { IDS } from '../constants/ids.ts';
import { categoryFailure, categoryRequest } from '../lib/category-api.ts';
import { integrationResponse } from '../lib/ingestion/integration-response.ts';
import { proposalKeyHeader, requireProposalKey } from '../lib/proposals/create.ts';

export default defineLogicFunction({
  universalIdentifier: IDS.CATEGORIES_LOGIC_FUNCTION,
  name: 'omnichannel-categories',
  timeoutSeconds: 30,
  handler: (request) =>
    integrationResponse(
      request,
      async () => {
        // When no user is delegated (API keys), Twenty supplies the application
        // token. Only a paired integration may act on records in that context.
        if (
          !process.env.TWENTY_APP_APPLICATION_ACCESS_TOKEN ||
          !process.env.TWENTY_APP_ACCESS_TOKEN ||
          process.env.TWENTY_APP_ACCESS_TOKEN === process.env.TWENTY_APP_APPLICATION_ACCESS_TOKEN
        ) {
          requireProposalKey(
            process.env.OMNICHANNEL_N8N_PROPOSAL_SECRET,
            request.headers[proposalKeyHeader],
            process.env.OMNICHANNEL_N8N_CREDENTIAL_FINGERPRINT,
          );
        }
        return categoryRequest(new RestApiClient({ runAs: 'user' }), request.body).catch(categoryFailure);
      },
      'CATEGORY_OPERATION_FAILED',
    ),
  httpRouteTriggerSettings: {
    path: '/omnichannel/v1/categories',
    httpMethod: 'POST',
    isAuthRequired: true,
    forwardedRequestHeaders: [proposalKeyHeader],
  },
});
