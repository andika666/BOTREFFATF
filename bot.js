require("dotenv").config();

const { Telegraf, Markup } = require("telegraf");
const fs = require("fs");

const bot = new Telegraf(process.env.BOT_TOKEN);

const CHANNEL = process.env.CHANNEL_USERNAME;
const CLAIM_COOLDOWN = 2 * 60 * 60 * 1000; // 2 jam
const JOIN_REWARD = 500;
const MIN_CLAIM = 20;
const MAX_CLAIM = 100;

let users = {};

if (fs.existsSync("users.json")) {
  users = JSON.parse(fs.readFileSync("users.json"));
}

function saveUsers() {
  fs.writeFileSync(
    "users.json",
    JSON.stringify(users, null, 2)
  );
}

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

    saveUsers();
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
    console.error("Membership check error:", error.message);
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

  // Referral
  if (args[1]) {

    const referrerId = String(args[1]);

    if (
      referrerId !== String(ctx.from.id) &&
      users[referrerId] &&
      !user.referredBy
    ) {

      user.referredBy = referrerId;

      users[referrerId].referrals += 1;

      saveUsers();
    }
  }

  await ctx.reply(
    `👋 Welcome to REFFATFBOT!

💰 Earn points by completing tasks
🎁 Claim rewards every 2 hours
👥 Invite friends and earn referral bonuses

📢 First, join our official channel:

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
          "✅ Verify Membership",
          "VERIFY_JOIN"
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

  const joined = await isMember(ctx.from.id);

  if (!joined) {

    return ctx.reply(
      `❌ Verification Failed

You haven't joined @AI_TRADING_FOREX yet.

Please join the channel first and press Verify again.`
    );
  }

  if (!user.joinReward) {

    user.balance += JOIN_REWARD;
    user.joinReward = true;

    saveUsers();

    return ctx.reply(
      `🎉 Task Completed!

You received:

💎 +${JOIN_REWARD} Points

💰 Balance: ${user.balance} Points

You can now claim rewards every 2 hours.`
    );
  }

  ctx.reply(
    `✅ You have already completed this task.

💰 Balance: ${user.balance} Points`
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

  const joined = await isMember(ctx.from.id);

  if (!joined) {

    return ctx.reply(
      `❌ Please join @AI_TRADING_FOREX first.`
    );
  }

  if (!user.joinReward) {

    return ctx.reply(
      `⚠️ Complete the Join Channel task first.`
    );
  }

  const now = Date.now();

  const elapsed = now - user.lastClaim;

  if (elapsed < CLAIM_COOLDOWN) {

    const remaining =
      CLAIM_COOLDOWN - elapsed;

    const hours =
      Math.floor(remaining / 3600000);

    const minutes =
      Math.floor(
        (remaining % 3600000) / 60000
      );

    return ctx.reply(
      `⏳ Claim is not ready yet.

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

  // Referral bonus
  if (
    user.referredBy &&
    users[user.referredBy]
  ) {

    const referralBonus =
      Math.floor(reward * 0.10);

    users[user.referredBy].balance +=
      referralBonus;
  }

  saveUsers();

  ctx.reply(
    `🎉 Claim Successful!

💎 Reward: +${reward} Points

💰 Balance: ${user.balance} Points

⏳ Next claim available in 2 hours.`
  );
});

/*
|--------------------------------------------------------------------------
| MENU
|--------------------------------------------------------------------------
*/

bot.command("menu", async (ctx) => {

  getUser(ctx);

  await ctx.reply(
    `🤖 REFFATFBOT

Choose an option below:`,
    Markup.inlineKeyboard([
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
      ],
      [
        Markup.button.callback(
          "📋 Tasks",
          "TASKS"
        )
      ]
    ])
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

  ctx.reply(
    `👤 YOUR PROFILE

🆔 ID: ${user.id}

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

  const botInfo = await bot.telegram.getMe();

  const referralLink =
    `https://t.me/${botInfo.username}?start=${user.id}`;

  ctx.reply(
    `👥 REFERRAL PROGRAM

Invite friends and earn 10% of their claim rewards.

👤 Your Referrals:
${user.referrals}

🔗 Your Referral Link:

${referralLink}`
  );
});

/*
|--------------------------------------------------------------------------
| TASKS
|--------------------------------------------------------------------------
*/

bot.action("TASKS", async (ctx) => {

  await ctx.answerCbQuery();

  const user = getUser(ctx);

  ctx.reply(
    `📋 TASKS

📢 Join @AI_TRADING_FOREX

Reward:
💎 +${JOIN_REWARD} Points

Status:
${user.joinReward ? "✅ Completed" : "❌ Not Completed"}`,
    Markup.inlineKeyboard([
      [
        Markup.button.url(
          "📢 Join",
          "https://t.me/AI_TRADING_FOREX"
        )
      ],
      [
        Markup.button.callback(
          "✅ Verify",
          "VERIFY_JOIN"
        )
      ]
    ])
  );
});

/*
|--------------------------------------------------------------------------
| ERROR HANDLER
|--------------------------------------------------------------------------
*/

bot.catch((error) => {
  console.error("BOT ERROR:", error);
});

/*
|--------------------------------------------------------------------------
| START BOT
|--------------------------------------------------------------------------
*/

bot.launch();

console.log("================================");
console.log("REFFATFBOT IS RUNNING");
console.log("Channel:", CHANNEL);
console.log("Claim cooldown: 2 hours");
console.log("================================");

process.once(
  "SIGINT",
  () => bot.stop("SIGINT")
);

process.once(
  "SIGTERM",
  () => bot.stop("SIGTERM")
);
