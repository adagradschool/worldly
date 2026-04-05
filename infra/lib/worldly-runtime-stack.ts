import { CfnOutput, Stack, StackProps } from "aws-cdk-lib";
import * as ecrassets from "aws-cdk-lib/aws-ecr-assets";
import * as iam from "aws-cdk-lib/aws-iam";
import * as ssm from "aws-cdk-lib/aws-ssm";
import * as agentcore from "aws-cdk-lib/aws-bedrockagentcore";
import { Construct } from "constructs";
import { join } from "node:path";

import { WorldlyAuthStack } from "./worldly-auth-stack";
import { WorldlyDbStack } from "./worldly-db-stack";

export interface WorldlyRuntimeStackProps extends StackProps {
  stage: string;
  auth: WorldlyAuthStack;
  db: WorldlyDbStack;
  apiBaseUrl: string;
  openRouterSecretName: string;
}

export class WorldlyRuntimeStack extends Stack {
  public readonly runtime: agentcore.CfnRuntime;
  public readonly endpoint: agentcore.CfnRuntimeEndpoint;

  constructor(scope: Construct, id: string, props: WorldlyRuntimeStackProps) {
    super(scope, id, props);

    const runtimeName = `worldly_runtime_${props.stage.toLowerCase()}_managed`;
    const endpointName = props.stage.toLowerCase();
    const discoveryUrl = `${props.auth.userPool.userPoolProviderUrl}/.well-known/openid-configuration`;

    const imageAsset = new ecrassets.DockerImageAsset(this, "WorldlyRuntimeImage", {
      directory: join(__dirname, "../../services/runtime"),
      platform: ecrassets.Platform.LINUX_ARM64,
    });

    const executionRole = new iam.Role(this, "WorldlyRuntimeExecutionRole", {
      assumedBy: new iam.ServicePrincipal("bedrock-agentcore.amazonaws.com", {
        conditions: {
          StringEquals: {
            "aws:SourceAccount": Stack.of(this).account,
          },
          ArnLike: {
            "aws:SourceArn": `arn:aws:bedrock-agentcore:${Stack.of(this).region}:${Stack.of(this).account}:*`,
          },
        },
      }),
      inlinePolicies: {
        RuntimePermissions: new iam.PolicyDocument({
          statements: [
            new iam.PolicyStatement({
              actions: ["ecr:GetAuthorizationToken"],
              resources: ["*"],
            }),
            new iam.PolicyStatement({
              actions: [
                "ecr:BatchCheckLayerAvailability",
                "ecr:BatchGetImage",
                "ecr:DescribeImages",
                "ecr:GetDownloadUrlForLayer",
              ],
              resources: [imageAsset.repository.repositoryArn],
            }),
            new iam.PolicyStatement({
              actions: ["s3:GetBucketLocation", "s3:GetBucketVersioning", "s3:ListBucket"],
              resources: [props.db.snapshotBucket.bucketArn],
            }),
            new iam.PolicyStatement({
              actions: ["s3:GetObject"],
              resources: [props.db.snapshotBucket.arnForObjects("*")],
            }),
            new iam.PolicyStatement({
              actions: ["secretsmanager:GetSecretValue"],
              resources: [
                `arn:aws:secretsmanager:${Stack.of(this).region}:${Stack.of(this).account}:secret:${props.openRouterSecretName}*`,
              ],
            }),
            new iam.PolicyStatement({
              actions: ["logs:DescribeLogGroups"],
              resources: [`arn:aws:logs:${Stack.of(this).region}:${Stack.of(this).account}:log-group:*`],
            }),
            new iam.PolicyStatement({
              actions: ["logs:CreateLogGroup", "logs:DescribeLogStreams"],
              resources: [
                `arn:aws:logs:${Stack.of(this).region}:${Stack.of(this).account}:log-group:/aws/bedrock-agentcore/runtimes/*`,
              ],
            }),
            new iam.PolicyStatement({
              actions: ["logs:CreateLogStream", "logs:PutLogEvents"],
              resources: [
                `arn:aws:logs:${Stack.of(this).region}:${Stack.of(this).account}:log-group:/aws/bedrock-agentcore/runtimes/*:log-stream:*`,
              ],
            }),
            new iam.PolicyStatement({
              actions: [
                "xray:PutTraceSegments",
                "xray:PutTelemetryRecords",
                "xray:GetSamplingRules",
                "xray:GetSamplingTargets",
              ],
              resources: ["*"],
            }),
            new iam.PolicyStatement({
              actions: ["cloudwatch:PutMetricData"],
              resources: ["*"],
              conditions: {
                StringEquals: {
                  "cloudwatch:namespace": "bedrock-agentcore",
                },
              },
            }),
          ],
        }),
      },
    });

    const runtime = new agentcore.CfnRuntime(this, "WorldlyRuntime", {
      agentRuntimeName: runtimeName,
      description: "Worldly ritual runtime hosted on Bedrock AgentCore",
      agentRuntimeArtifact: {
        containerConfiguration: {
          containerUri: imageAsset.imageUri,
        },
      },
      roleArn: executionRole.roleArn,
      networkConfiguration: {
        networkMode: "PUBLIC",
      },
      protocolConfiguration: "HTTP",
      authorizerConfiguration: {
        customJwtAuthorizer: {
          discoveryUrl,
          allowedClients: [props.auth.userPoolClient.userPoolClientId],
        },
      },
      lifecycleConfiguration: {
        idleRuntimeSessionTimeout: 15 * 60,
        maxLifetime: 8 * 60 * 60,
      },
      environmentVariables: {
        AWS_REGION: Stack.of(this).region,
        AGENT_RUNTIME_CRUD_BASE_URL: props.apiBaseUrl,
        SNAPSHOT_BUCKET_NAME: props.db.snapshotBucket.bucketName,
        OPENROUTER_API_KEY_SECRET_ID: props.openRouterSecretName,
      },
      tags: {
        stage: props.stage,
        app: "worldly",
      },
    });
    runtime.node.addDependency(imageAsset);
    runtime.node.addDependency(executionRole);

    const endpoint = new agentcore.CfnRuntimeEndpoint(this, "WorldlyRuntimeEndpoint", {
      agentRuntimeId: runtime.attrAgentRuntimeId,
      agentRuntimeVersion: runtime.attrAgentRuntimeVersion,
      name: endpointName,
      description: `Worldly ${props.stage} runtime endpoint`,
      tags: {
        stage: props.stage,
        app: "worldly",
      },
    });

    new ssm.StringParameter(this, "WorldlyRuntimeArnParameter", {
      parameterName: `/worldly/${props.stage}/runtime/agent-runtime-arn`,
      stringValue: runtime.attrAgentRuntimeArn,
    });

    new ssm.StringParameter(this, "WorldlyRuntimeQualifierParameter", {
      parameterName: `/worldly/${props.stage}/runtime/qualifier`,
      stringValue: endpointName,
    });

    new CfnOutput(this, "WorldlyAgentRuntimeArn", {
      value: runtime.attrAgentRuntimeArn,
    });

    new CfnOutput(this, "WorldlyAgentRuntimeId", {
      value: runtime.attrAgentRuntimeId,
    });

    new CfnOutput(this, "WorldlyAgentRuntimeEndpointArn", {
      value: endpoint.attrAgentRuntimeEndpointArn,
    });

    new CfnOutput(this, "WorldlyAgentRuntimeQualifier", {
      value: endpointName,
    });

    this.runtime = runtime;
    this.endpoint = endpoint;
  }
}
