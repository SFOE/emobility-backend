import { APIGatewayProxyResult } from 'aws-lambda';
import { APIGatewayProxyEventV2WithLambdaAuthorizer } from 'aws-lambda/trigger/api-gateway-proxy';
import { ErrorHandler } from '/opt/nodejs/api/error/api-error-handler';
import { OCPIAuthorizerContext } from '/opt/nodejs/api/base.model';
import { prepareOCPIResponse } from '/opt/nodejs/utils/api.utils';
import { Tariff } from '/opt/nodejs/modules/ocpi-tariffs/ocpi-tariffs.model';
import {
  assertBodyConsistency,
  assertNotBootstrap,
  assertPathPartyRegistered,
  assertValidPathIdentifiers,
  formatParties,
  formatParty,
  parseRequestBody,
  withVersionCheck,
} from '/opt/nodejs/utils/ocpi-guards';
import { putRawToS3 } from '/opt/nodejs/aws/s3';
import { publishIngestionEvent } from '/opt/nodejs/aws/sqs';
import { Aws } from '/opt/nodejs/aws/constants';

export const handler = withVersionCheck(
  (_event, auth, path) =>
    assertNotBootstrap(auth, 'tariffs/put') ??
    assertValidPathIdentifiers(
      path,
      'tariffs/put',
      formatParties(auth.roles),
    ) ??
    assertPathPartyRegistered(auth, path, 'tariffs/put'),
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
      tariff_id: pathTariffId,
    } = pathParams;

    // Parse and validate the incoming tariff payload
    const bodyResult = parseRequestBody<Tariff>(event.body);
    if (!bodyResult.success) {
      console.error(
        `[OCPI][tariffs/put] Rejected — invalid or missing request body from ${formatParty(pathParams)}`,
      );
      return bodyResult.error;
    }
    const tariff = bodyResult.data;

    // Ensure path identifiers match the body and contain no characters that would break S3 key paths
    const bodyError = assertBodyConsistency(
      tariff,
      pathCountryCode,
      pathPartyId,
      pathTariffId,
      'tariffs/put',
      formatParty(pathParams),
    );
    if (bodyError) {
      return bodyError;
    }

    const receivedAt = new Date().toISOString();

    // Persist the raw tariff payload to S3 as the canonical ingestion record
    let s3Key: string;
    try {
      s3Key = await putRawToS3(
        tariff,
        'tariffs',
        'PUT',
        pathCountryCode!,
        pathPartyId!,
        [`tariff_id=${pathTariffId}`],
        receivedAt,
      );
      console.info(
        `[OCPI][tariffs/put] Raw tariff stored to s3://${Aws.rawDataBucketName}/${s3Key} from ${formatParty(pathParams)}`,
      );
    } catch (err) {
      console.error(
        `[OCPI][tariffs/put] S3 write failed for ${tariff.country_code}/${tariff.party_id}/${tariff.id} from ${formatParty(pathParams)}:`,
        err,
      );
      return ErrorHandler.handleError(err);
    }

    // Publish an ingestion event to SQS so downstream processors can pick up the S3 object
    try {
      await publishIngestionEvent({
        action: 'PUT',
        type: 'tariffs',
        tariff_id: pathTariffId!,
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
        `[OCPI][tariffs/put] Ingested tariff ${tariff.country_code}/${tariff.party_id}/${tariff.id} from ${formatParty(pathParams)} → s3:${s3Key}`,
      );
    } catch (err) {
      console.error(
        `[OCPI][tariffs/put] SQS publish failed — orphaned S3 object at s3://${Aws.rawDataBucketName}/${s3Key} from ${formatParty(pathParams)}:`,
        err,
      );
      return ErrorHandler.handleError(err);
    }

    // PUT returns no data per OCPI spec
    return prepareOCPIResponse(null);
  } catch (err) {
    console.error(
      `[OCPI][tariffs/put] Unexpected error for party ${formatParty(pathParams)}:`,
      err,
    );
    return ErrorHandler.handleError(err);
  }
});
