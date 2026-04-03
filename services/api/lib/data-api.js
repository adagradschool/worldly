"use strict";

const {
  BeginTransactionCommand,
  CommitTransactionCommand,
  ExecuteStatementCommand,
  RDSDataClient,
  RollbackTransactionCommand,
} = require("@aws-sdk/client-rds-data");

function dbParameter(name, value, options = {}) {
  if (value === null || value === undefined) {
    return { name, value: { isNull: true } };
  }
  if (options.typeHint === "TIMESTAMP") {
    return { name, typeHint: "TIMESTAMP", value: { stringValue: String(value) } };
  }
  if (typeof value === "boolean") {
    return { name, value: { booleanValue: value } };
  }
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { name, value: { longValue: value } }
      : { name, value: { doubleValue: value } };
  }
  return { name, value: { stringValue: String(value) } };
}

function decodeField(field) {
  if (!field) return null;
  if (field.isNull) return null;
  if ("stringValue" in field) return field.stringValue;
  if ("longValue" in field) return Number(field.longValue);
  if ("doubleValue" in field) return Number(field.doubleValue);
  if ("booleanValue" in field) return Boolean(field.booleanValue);
  return null;
}

function firstRecordAsObject(response) {
  if (!response.records?.length || !response.columnMetadata?.length) {
    return null;
  }
  const record = response.records[0];
  const output = {};
  for (let index = 0; index < response.columnMetadata.length; index += 1) {
    output[response.columnMetadata[index].name] = decodeField(record[index]);
  }
  return output;
}

function recordsAsObjects(response) {
  if (!response.records?.length || !response.columnMetadata?.length) {
    return [];
  }
  return response.records.map((record) => {
    const output = {};
    for (let index = 0; index < response.columnMetadata.length; index += 1) {
      output[response.columnMetadata[index].name] = decodeField(record[index]);
    }
    return output;
  });
}

function createDataApi({ resourceArn, secretArn, database, region }) {
  const client = new RDSDataClient({
    region: region || process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || "us-east-1",
  });

  async function executeStatement(sql, parameters = [], transactionId) {
    return client.send(
      new ExecuteStatementCommand({
        resourceArn,
        secretArn,
        database,
        sql,
        parameters,
        transactionId,
        includeResultMetadata: true,
      }),
    );
  }

  async function withTransaction(fn) {
    const begin = await client.send(
      new BeginTransactionCommand({
        resourceArn,
        secretArn,
        database,
      }),
    );
    const transactionId = begin.transactionId;

    try {
      const result = await fn(transactionId);
      await client.send(
        new CommitTransactionCommand({
          resourceArn,
          secretArn,
          transactionId,
        }),
      );
      return result;
    } catch (error) {
      if (transactionId) {
        await client
          .send(
            new RollbackTransactionCommand({
              resourceArn,
              secretArn,
              transactionId,
            }),
          )
          .catch(() => {});
      }
      throw error;
    }
  }

  return {
    dbParameter,
    executeStatement,
    firstRecordAsObject,
    recordsAsObjects,
    withTransaction,
  };
}

module.exports = {
  createDataApi,
  dbParameter,
  firstRecordAsObject,
  recordsAsObjects,
};
