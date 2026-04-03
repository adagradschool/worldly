"use strict";

function buildDisplayName(claims) {
  return claims.name || claims.given_name || claims.email || null;
}

function createUsersService(db, workspaceBootstrap) {
  async function ensureUser(claims) {
    const provider = "cognito";
    const subject = claims.sub;
    const email = claims.email ?? null;
    const displayName = buildDisplayName(claims);
    const claimsJson = JSON.stringify(claims);

    const user = await db.withTransaction(async (transactionId) => {
      const user = db.firstRecordAsObject(
        await db.executeStatement(
          `
            INSERT INTO users (email, display_name)
            VALUES (:email, :display_name)
            ON CONFLICT (email) DO UPDATE
            SET display_name = COALESCE(EXCLUDED.display_name, users.display_name)
            RETURNING id, email, display_name, timezone
          `,
          [db.dbParameter("email", email), db.dbParameter("display_name", displayName)],
          transactionId,
        ),
      );

      await db.executeStatement(
        `
          INSERT INTO user_auth_identities (user_id, provider, subject, email, claims_json)
          VALUES (CAST(:user_id AS uuid), :provider, :subject, :email, CAST(:claims_json AS jsonb))
          ON CONFLICT (provider, subject) DO UPDATE
          SET
            user_id = EXCLUDED.user_id,
            email = EXCLUDED.email,
            claims_json = EXCLUDED.claims_json
        `,
        [
          db.dbParameter("user_id", user.id),
          db.dbParameter("provider", provider),
          db.dbParameter("subject", subject),
          db.dbParameter("email", email),
          db.dbParameter("claims_json", claimsJson),
        ],
        transactionId,
      );

      return user;
    });

    if (workspaceBootstrap) {
      await workspaceBootstrap.ensureDefaultWorkspace({ userId: user.id });
    }

    return user;
  }

  return {
    ensureUser,
  };
}

module.exports = {
  buildDisplayName,
  createUsersService,
};
