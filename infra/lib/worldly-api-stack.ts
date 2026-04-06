import { CfnOutput, Duration, Stack, StackProps } from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as authorizers from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { join } from "node:path";

import { WorldlyAuthStack } from "./worldly-auth-stack";
import { WorldlyDbStack } from "./worldly-db-stack";

export interface WorldlyApiStackProps extends StackProps {
  stage: string;
  auth: WorldlyAuthStack;
  db: WorldlyDbStack;
  allowedOrigins: string[];
  runtimeTokenSecret?: string;
}

export class WorldlyApiStack extends Stack {
  public readonly api: apigwv2.HttpApi;

  constructor(scope: Construct, id: string, props: WorldlyApiStackProps) {
    super(scope, id, props);

    const handler = new lambda.Function(this, "WorldlyCrudHandler", {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "index.handler",
      code: lambda.Code.fromAsset(join(__dirname, "../../services/api")),
      timeout: Duration.seconds(10),
      environment: {
        WORLDLY_STAGE: props.stage,
        WORLDLY_RUNTIME_TOKEN_SECRET:
          props.runtimeTokenSecret ?? `worldly-dev-runtime-secret-${Stack.of(this).account}`,
        DATABASE_CLUSTER_ARN: props.db.cluster.clusterArn,
        DATABASE_SECRET_ARN: props.db.cluster.secret?.secretArn ?? "",
        DATABASE_NAME: props.db.databaseName,
        SNAPSHOT_BUCKET_NAME: props.db.snapshotBucket.bucketName,
      },
    });

    props.db.cluster.grantDataApiAccess(handler);
    props.db.cluster.secret?.grantRead(handler);
    props.db.snapshotBucket.grantReadWrite(handler);

    const api = new apigwv2.HttpApi(this, "WorldlyCrudApi", {
      apiName: `worldly-crud-${props.stage}`,
      corsPreflight: {
        allowHeaders: ["authorization", "content-type"],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowOrigins: props.allowedOrigins,
      },
    });

    const integration = new integrations.HttpLambdaIntegration("WorldlyCrudIntegration", handler);

    const jwtAuthorizer = new authorizers.HttpJwtAuthorizer(
      "WorldlyJwtAuthorizer",
      props.auth.userPool.userPoolProviderUrl,
      {
        jwtAudience: [props.auth.userPoolClient.userPoolClientId],
      },
    );

    api.addRoutes({
      path: "/health",
      methods: [apigwv2.HttpMethod.GET],
      integration,
    });

    api.addRoutes({
      path: "/me",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/ritual-runs",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/ritual-runs/{runId}",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/ritual-runs/{runId}/events",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/runtime/runs/{runId}/events",
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      integration,
    });

    api.addRoutes({
      path: "/runtime/runs/{runId}/bootstrap",
      methods: [apigwv2.HttpMethod.GET],
      integration,
    });

    api.addRoutes({
      path: "/runtime/runs/{runId}/status",
      methods: [apigwv2.HttpMethod.POST],
      integration,
    });

    api.addRoutes({
      path: "/runtime/runs/{runId}/accept",
      methods: [apigwv2.HttpMethod.POST],
      integration,
    });

    api.addRoutes({
      path: "/runtime/runs/{runId}/proposal",
      methods: [apigwv2.HttpMethod.POST],
      integration,
    });

    api.addRoutes({
      path: "/state/home",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/state/projects",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/state/history",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/state/journal",
      methods: [apigwv2.HttpMethod.GET],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/state/artifact",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/state/restore",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/staged-change-sets/{changeSetId}/accept",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer: jwtAuthorizer,
    });

    api.addRoutes({
      path: "/staged-change-sets/{changeSetId}/reset",
      methods: [apigwv2.HttpMethod.POST],
      integration,
      authorizer: jwtAuthorizer,
    });

    new CfnOutput(this, "WorldlyCrudApiUrl", {
      value: api.apiEndpoint,
    });

    this.api = api;
  }
}
