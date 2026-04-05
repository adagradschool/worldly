import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

export interface WorldlyDbStackProps extends StackProps {
  stage: string;
}

export class WorldlyDbStack extends Stack {
  public readonly cluster: rds.DatabaseCluster;
  public readonly databaseName: string;
  public readonly snapshotBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: WorldlyDbStackProps) {
    super(scope, id, props);

    const stageSuffix = props.stage.toLowerCase();
    const databaseName = "worldly";
    const vpc = ec2.Vpc.fromLookup(this, "DefaultVpc", { isDefault: true });

    const cluster = new rds.DatabaseCluster(this, "WorldlyDatabase", {
      clusterIdentifier: `worldly-${stageSuffix}-db`,
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.VER_16_6,
      }),
      vpc,
      vpcSubnets: {
        subnetType: ec2.SubnetType.PUBLIC,
      },
      writer: rds.ClusterInstance.serverlessV2("writer"),
      serverlessV2MinCapacity: 0,
      serverlessV2MaxCapacity: 2,
      serverlessV2AutoPauseDuration: Duration.minutes(10),
      defaultDatabaseName: databaseName,
      credentials: rds.Credentials.fromGeneratedSecret("worldly_admin"),
      enableDataApi: true,
      storageEncrypted: true,
      removalPolicy: RemovalPolicy.SNAPSHOT,
      deletionProtection: false,
    });

    const snapshotBucket = new s3.Bucket(this, "WorldlySnapshotBucket", {
      bucketName: `worldly-${stageSuffix}-${Stack.of(this).account}-snapshots`,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: false,
      removalPolicy: RemovalPolicy.RETAIN,
      autoDeleteObjects: false,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
    });

    new CfnOutput(this, "WorldlyDatabaseName", {
      value: databaseName,
    });

    new CfnOutput(this, "WorldlyDatabaseClusterArn", {
      value: cluster.clusterArn,
    });

    new CfnOutput(this, "WorldlyDatabaseClusterIdentifier", {
      value: cluster.clusterIdentifier,
    });

    if (!cluster.secret) {
      throw new Error("Expected Aurora cluster secret to be created");
    }

    new CfnOutput(this, "WorldlyDatabaseSecretArn", {
      value: cluster.secret.secretArn,
    });

    new CfnOutput(this, "WorldlySnapshotBucketName", {
      value: snapshotBucket.bucketName,
    });

    this.cluster = cluster;
    this.databaseName = databaseName;
    this.snapshotBucket = snapshotBucket;
  }
}
