import { CfnOutput, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import * as cognito from "aws-cdk-lib/aws-cognito";
import { Construct } from "constructs";

export interface WorldlyAuthStackProps extends StackProps {
  stage: string;
  callbackUrls: string[];
  logoutUrls: string[];
  domainPrefix?: string;
}

export class WorldlyAuthStack extends Stack {
  public readonly userPool: cognito.UserPool;
  public readonly userPoolClient: cognito.UserPoolClient;
  public readonly managedLoginBaseUrl: string;

  constructor(scope: Construct, id: string, props: WorldlyAuthStackProps) {
    super(scope, id, props);

    const stageSuffix = props.stage.toLowerCase();
    const accountId = Stack.of(this).account;
    const region = Stack.of(this).region;

    const userPool = new cognito.UserPool(this, "WorldlyUserPool", {
      userPoolName: `worldly-${stageSuffix}`,
      selfSignUpEnabled: true,
      signInAliases: { email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      passwordPolicy: {
        minLength: 12,
        requireUppercase: true,
        requireLowercase: true,
        requireDigits: true,
        requireSymbols: false,
      },
      removalPolicy: RemovalPolicy.RETAIN,
      deletionProtection: false,
      standardAttributes: {
        email: {
          required: false,
          mutable: true,
        },
      },
    });

    const userPoolClient = userPool.addClient("WorldlyWebClient", {
      userPoolClientName: `worldly-web-${stageSuffix}`,
      generateSecret: false,
      authFlows: {
        userPassword: true,
        userSrp: true,
      },
      oAuth: {
        flows: {
          authorizationCodeGrant: true,
        },
        scopes: [
          cognito.OAuthScope.OPENID,
          cognito.OAuthScope.EMAIL,
          cognito.OAuthScope.PROFILE,
        ],
        callbackUrls: props.callbackUrls,
        logoutUrls: props.logoutUrls,
      },
      supportedIdentityProviders: [cognito.UserPoolClientIdentityProvider.COGNITO],
      preventUserExistenceErrors: true,
      enableTokenRevocation: true,
    });

    const domainPrefix =
      props.domainPrefix ?? `worldly-${stageSuffix}-${accountId}-cdk`.toLowerCase();

    const domain = userPool.addDomain("WorldlyHostedLoginDomain", {
      cognitoDomain: {
        domainPrefix,
      },
    });

    const managedLoginBaseUrl = `https://${domain.domainName}.auth.${region}.amazoncognito.com`;
    const defaultCallbackUrl = props.callbackUrls[0];
    const authorizeUrl = defaultCallbackUrl
      ? `${managedLoginBaseUrl}/oauth2/authorize?client_id=${userPoolClient.userPoolClientId}&response_type=code&scope=openid+email+profile&redirect_uri=${encodeURIComponent(defaultCallbackUrl)}`
      : managedLoginBaseUrl;

    new CfnOutput(this, "WorldlyAuthRegion", {
      value: region,
    });

    new CfnOutput(this, "WorldlyUserPoolId", {
      value: userPool.userPoolId,
    });

    new CfnOutput(this, "WorldlyUserPoolClientId", {
      value: userPoolClient.userPoolClientId,
    });

    new CfnOutput(this, "WorldlyManagedLoginDomain", {
      value: domain.domainName,
    });

    new CfnOutput(this, "WorldlyManagedLoginBaseUrl", {
      value: managedLoginBaseUrl,
    });

    new CfnOutput(this, "WorldlyAuthorizeUrl", {
      value: authorizeUrl,
    });

    new CfnOutput(this, "WorldlyJwtIssuer", {
      value: userPool.userPoolProviderUrl,
    });

    new CfnOutput(this, "WorldlyJwksUrl", {
      value: `${userPool.userPoolProviderUrl}/.well-known/jwks.json`,
    });

    this.userPool = userPool;
    this.userPoolClient = userPoolClient;
    this.managedLoginBaseUrl = managedLoginBaseUrl;
  }
}
