import { APIGatewayProxyResult } from 'aws-lambda';
import { APIGatewayProxyEventV2WithLambdaAuthorizer } from 'aws-lambda/trigger/api-gateway-proxy';
import { ErrorHandler } from '/opt/nodejs/api/error/api-error-handler';
import { OCPIAuthorizerContext } from '/opt/nodejs/api/base.model';
import { prepareOCPIResponse } from '/opt/nodejs/utils/api.utils';
import {
  assertNotBootstrap,
  assertPathPartyRegistered,
  assertValidPathIdentifiers,
  formatParties,
  formatParty,
  assertValidPatchLastUpdated,
  parseRequestBody,
  withVersionCheck,
} from '/opt/nodejs/utils/ocpi-guards';
import { putRawToS3 } from '/opt/nodejs/aws/s3';
import { publishIngestionEvent } from '/opt/nodejs/aws/sqs';
import { Aws } from '/opt/nodejs/aws/constants';

export const handler = withVersionCheck(
  (_event, auth, path) =>
    assertNotBootstrap(auth, 'locations/patch') ??
    assertValidPathIdentifiers(
      path,
      'locations/patch',
      formatParties(auth.roles),
    ) ??
    assertPathPartyRegistered(auth, path, 'locations/patch'),
)(async (
  event: APIGatewayProxyEventV2WithLambdaAuthorizer<OCPIAuthorizerContext>,
  _authContext: OCPIAuthorizerContext,
  ocpiVersion: string,
  pathParams,
): Promise<APIGatewayProxyResult> => {
  try {
    const {
      country_code: pathCountryCode,
      party_id: pathPartyId,
      location_id: pathLocationId,
      evse_uid: pathEvseUid,
      connector_id: pathConnectorId,
    } = pathParams;

    // PATCH body is a partial object — parse as a generic map to avoid enforcing all mandatory fields, but last_updated MUST be present per OCPI spec
    const bodyResult = parseRequestBody<Record<string, unknown>>(event.body);
    if (!bodyResult.success) {
      console.error(
        `[OCPI][locations/patch] Rejected — invalid or missing request body from ${formatParty(pathParams)}`,
      );
      return bodyResult.error;
    }
    const patch = bodyResult.data;

    const lastUpdatedError = assertValidPatchLastUpdated(
      patch,
      formatParty(pathParams),
      'locations/patch',
    );
    if (lastUpdatedError) {
      return lastUpdatedError;
    }

    const receivedAt = new Date().toISOString();

    // Persist the raw patch payload to S3 as the canonical ingestion record
    let s3Key: string;
    try {
      s3Key = await putRawToS3(
        patch,
        'connector',
        'PATCH',
        pathCountryCode!,
        pathPartyId!,
        [
          `location_id=${pathLocationId}`,
          `evse_uid=${pathEvseUid}`,
          `connector_id=${pathConnectorId}`,
        ],
        receivedAt,
      );
      console.info(
        `[OCPI][locations/patch] Raw connector patch stored to s3://${Aws.rawDataBucketName}/${s3Key} from ${formatParty(pathParams)}`,
      );
    } catch (err) {
      console.error(
        `[OCPI][locations/patch] S3 write failed for ${pathCountryCode}/${pathPartyId}/${pathLocationId}/${pathEvseUid}/${pathConnectorId} from ${formatParty(pathParams)}:`,
        err,
      );
      return ErrorHandler.handleError(err);
    }

    // Publish an ingestion event to SQS so downstream processors can pick up the S3 object
    try {
      await publishIngestionEvent({
        action: 'PATCH',
        type: 'connector',
        location_id: pathLocationId!,
        evse_uid: pathEvseUid!,
        connector_id: pathConnectorId!,
        country_code: pathCountryCode!,
        party_id: pathPartyId!,
        ocpi_version: ocpiVersion,
        received_at: receivedAt,
        raw: {
          bucket: Aws.rawDataBucketName,
          key: s3Key,
        },
      });
      console.info(
        `[OCPI][locations/patch] Ingested connector patch ${pathCountryCode}/${pathPartyId}/${pathLocationId}/${pathEvseUid}/${pathConnectorId} from ${formatParty(pathParams)} → s3:${s3Key}`,
      );
    } catch (err) {
      console.error(
        `[OCPI][locations/patch] SQS publish failed — orphaned S3 object at s3://${Aws.rawDataBucketName}/${s3Key} from ${formatParty(pathParams)}:`,
        err,
      );
      return ErrorHandler.handleError(err);
    }

    // PATCH returns no data per OCPI spec
    return prepareOCPIResponse(null);
  } catch (err) {
    console.error(
      `[OCPI][locations/patch] Unexpected error for party ${formatParty(pathParams)}:`,
      err,
    );
    return ErrorHandler.handleError(err);
  }
});
