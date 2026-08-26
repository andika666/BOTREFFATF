const { Telegraf, Markup } = require("telegraf");

const bot = new Telegraf(process.env.BOT_TOKEN);

const CHANNEL = process.env.CHANNEL_USERNAME;

const CLAIM_COOLDOWN = 2 * 60 * 60 * 1000;
const JOIN_REWARD = 500;
const MIN_CLAIM = 20;
const MAX_CLAIM = 100;

// Temporary memory database.
// We will replace this with PostgreSQL later.
const users = global.users || {};
global.users = users;

function getUser(ctx) {
  const id = String(ctx.from.id);

  if (!users[id]) {
    users[id] = {
      id: ctx.from.id,
      username: ctx.from.username || "",
      balance: 0,
      referrals: 0,
      referredBy: null,
      joinReward: false,
      lastClaim: 0
    };
  }

  return users[id];
}

async function isMember(userId) {
  try {
    const member = await bot.telegram.getChatMember(
      CHANNEL,
      userId
    );

    return [
      "member",
      "administrator",
      "creator"
    ].includes(member.status);

  } catch (error) {
    console.error(
      "Membership check error:",
      error.message
    );

    return false;
  }
}

/*
|--------------------------------------------------------------------------
| START
|--------------------------------------------------------------------------
*/

bot.start(async (ctx) => {

  const user = getUser(ctx);

  const args = ctx.message.text.split(" ");

  if (
    args[1] &&
    !user.referredBy
  ) {

    const referrerId = String(args[1]);

    if (
      referrerId !== String(ctx.from.id) &&
      users[referrerId]
    ) {

      user.referredBy = referrerId;

      users[referrerId].referrals += 1;
    }
  }

  await ctx.reply(
    `👋 Welcome to REFFATFBOT!

💎 Earn points
🎁 Claim every 2 hours
👥 Invite friends
📋 Complete tasks

First, join our official channel:

@AI_TRADING_FOREX`,
    Markup.inlineKeyboard([
      [
        Markup.button.url(
          "📢 Join Channel",
          "https://t.me/AI_TRADING_FOREX"
        )
      ],
      [
        Markup.button.callback(
          "✅ Verify",
          "VERIFY_JOIN"
        )
      ],
      [
        Markup.button.callback(
          "🎁 Claim",
          "CLAIM"
        )
      ],
      [
        Markup.button.callback(
          "👤 Profile",
          "PROFILE"
        ),
        Markup.button.callback(
          "👥 Referral",
          "REFERRAL"
        )
      ]
    ])
  );
});

/*
|--------------------------------------------------------------------------
| VERIFY JOIN
|--------------------------------------------------------------------------
*/

bot.action("VERIFY_JOIN", async (ctx) => {

  await ctx.answerCbQuery();

  const user = getUser(ctx);

  const joined = await isMember(
    ctx.from.id
  );

  if (!joined) {

    return ctx.reply(
      `❌ Verification Failed

Please join:

@AI_TRADING_FOREX

Then press Verify again.`
    );
  }

  if (!user.joinReward) {

    user.balance += JOIN_REWARD;

    user.joinReward = true;

    return ctx.reply(
      `🎉 Task Completed!

💎 Reward:
+${JOIN_REWARD} Points

💰 Balance:
${user.balance} Points`
    );
  }

  return ctx.reply(
    `✅ Task already completed.

💰 Balance:
${user.balance} Points`
  );
});

/*
|--------------------------------------------------------------------------
| CLAIM
|--------------------------------------------------------------------------
*/

bot.action("CLAIM", async (ctx) => {

  await ctx.answerCbQuery();

  const user = getUser(ctx);

  const joined = await isMember(
    ctx.from.id
  );

  if (!joined) {

    return ctx.reply(
      `❌ You must join @AI_TRADING_FOREX first.`
    );
  }

  if (!user.joinReward) {

    return ctx.reply(
      `⚠️ Please complete the Join Channel task first.`
    );
  }

  const now = Date.now();

  const elapsed =
    now - user.lastClaim;

  if (
    elapsed < CLAIM_COOLDOWN
  ) {

    const remaining =
      CLAIM_COOLDOWN - elapsed;

    const hours =
      Math.floor(
        remaining / 3600000
      );

    const minutes =
      Math.floor(
        (remaining % 3600000) /
        60000
      );

    return ctx.reply(
      `⏳ Claim unavailable.

Next claim:
${hours}h ${minutes}m`
    );
  }

  const reward =
    Math.floor(
      Math.random() *
      (MAX_CLAIM - MIN_CLAIM + 1)
    ) + MIN_CLAIM;

  user.balance += reward;

  user.lastClaim = now;

  if (
    user.referredBy &&
    users[user.referredBy]
  ) {

    const bonus =
      Math.floor(
        reward * 0.10
      );

    users[user.referredBy].balance +=
      bonus;
  }

  return ctx.reply(
    `🎉 Claim Successful!

💎 Reward:
+${reward} Points

💰 Balance:
${user.balance} Points

⏳ Next claim:
2 hours`
  );
});

/*
|--------------------------------------------------------------------------
| PROFILE
|--------------------------------------------------------------------------
*/

bot.action("PROFILE", async (ctx) => {

  await ctx.answerCbQuery();

  const user = getUser(ctx);

  return ctx.reply(
    `👤 YOUR PROFILE

🆔 ID:
${user.id}

💰 Balance:
${user.balance} Points

👥 Referrals:
${user.referrals}`
  );
});

/*
|--------------------------------------------------------------------------
| REFERRAL
|--------------------------------------------------------------------------
*/

bot.action("REFERRAL", async (ctx) => {

  await ctx.answerCbQuery();

  const user = getUser(ctx);

  const botInfo =
    await bot.telegram.getMe();

  const link =
    `https://t.me/${botInfo.username}?start=${user.id}`;

  return ctx.reply(
    `👥 REFERRAL PROGRAM

Invite friends and earn 10%
of their claim rewards.

👤 Referrals:
${user.referrals}

🔗 Your Referral Link:

${link}`
  );
});

/*
|--------------------------------------------------------------------------
| VERCEL WEBHOOK
|--------------------------------------------------------------------------
*/

module.exports = async (req, res) => {

  try {

    if (req.method !== "POST") {

      return res.status(200).json({
        status: "REFFATFBOT ONLINE"
      });
    }

    await bot.handleUpdate(
      req.body
    );

    return res.status(200).json({
      ok: true
    });

  } catch (error) {

    console.error(
      "Webhook error:",
      error
    );

    return res.status(500).json({
      ok: false
    });
  }
};
