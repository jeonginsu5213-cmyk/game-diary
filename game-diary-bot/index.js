require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const admin = require('firebase-admin');

// 1. Firebase 초기화
const serviceAccount = require('./serviceAccountKey.json');
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    storageBucket: 'gamediary-a7692.firebasestorage.app' 
});
const db = admin.firestore();
const bucket = admin.storage().bucket();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildMembers, 
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent 
    ],
});

const activeSessions = new Map();

client.once('ready', () => {
    console.log('--------------------------------------');
    console.log('🤖 [Game Diary] 제목 설정 및 프로필 수집 모드 가동!');
    console.log('--------------------------------------');
});

// 🎤 음성 채널 세션 관리
client.on('voiceStateUpdate', async (oldState, newState) => {
    const member = newState.member || oldState.member;
    if (!member || member.user.bot) return;

    const username = member.user.username;
    const nickname = member.displayName;
    const avatarURL = member.user.displayAvatarURL({ format: 'png', size: 256 });
    
    const oldChannel = oldState.channel;
    const newChannel = newState.channel;

    // 세션 시작 (첫 입장)
    if (!oldChannel && newChannel) {
        const channelId = newChannel.id;
        if (!activeSessions.has(channelId)) {
            activeSessions.set(channelId, {
                channelName: newChannel.name,
                sessionTitle: `${newChannel.name}의 게임 시간`, // 🌟 기본 제목 설정[cite: 5]
                startTime: Date.now(),
                participants: new Set([username]),
                displayNames: new Map([[username, nickname]]),
                profileImages: new Map([[username, avatarURL]]),
                gameLogs: {},
                pendingScreenshots: [] 
            });

            // 🌟 사용자에게 제목 요청 메시지 전송[cite: 5]
            const logChannel = newState.guild.channels.cache.find(c => c.name === '일기장-스샷');
            if (logChannel) {
                logChannel.send(`🎮 **세션이 시작되었습니다!**\n오늘의 일기 제목을 입력해주세요. (예: \`제목: 심야 롤 랭크전\`)`);
            }
            console.log(`[Session] 🟢 세션 시작: ${newChannel.name}`);
        } else {
            const session = activeSessions.get(channelId);
            session.participants.add(username);
            session.displayNames.set(username, nickname);
            session.profileImages.set(username, avatarURL);
        }
    } 
    // 세션 종료 (마지막 퇴장)
    else if (oldChannel && !newChannel) {
        const channelId = oldChannel.id;
        if (activeSessions.has(channelId)) {
            const remainingHumans = oldChannel.members.filter(m => !m.user.bot).size;
            if (remainingHumans === 0) {
                const session = activeSessions.get(channelId);
                const endTime = Date.now();
                
                const diaryData = {
                    guildName: oldState.guild.name, 
                    guildIcon: oldState.guild.iconURL({ format: 'png', size: 512 }),
                    channelName: session.channelName,
                    sessionTitle: session.sessionTitle, // 🌟 저장된 제목 반영[cite: 5]
                    startTime: admin.firestore.Timestamp.fromMillis(session.startTime),
                    endTime: admin.firestore.Timestamp.fromMillis(endTime),
                    totalDurationMin: Math.floor((endTime - session.startTime) / 1000 / 60),
                    participants: Array.from(session.participants),
                    displayNames: Object.fromEntries(session.displayNames),
                    profileImages: Object.fromEntries(session.profileImages),
                    games: Object.entries(session.gameLogs).map(([name, data]) => ({
                        title: name,
                        playTimeMin: Math.floor(data.totalPlayTime / 1000 / 60),
                        players: Array.from(data.players),
                        iconURL: data.iconURL 
                    })),
                    screenshots: session.pendingScreenshots 
                };

                try {
                    await db.collection('sessions').add(diaryData);
                    console.log(`✅ [Firebase] 일기 저장 완료! (제목: ${session.sessionTitle})`);
                } catch (e) { console.error('❌ 저장 실패:', e); }
                activeSessions.delete(channelId);
            }
        }
    }
});

// 📸 메시지 감지 (제목 설정 및 스크린샷 수집)
client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    const channelId = message.member?.voice?.channelId;
    if (!channelId || !activeSessions.has(channelId)) return;
    const session = activeSessions.get(channelId);

    // 🌟 일기장 제목 설정 명령어[cite: 5]
    if (message.content.startsWith('제목:')) {
        const inputTitle = message.content.replace('제목:', '').trim();
        if (inputTitle) {
            session.sessionTitle = inputTitle;
            message.react('✍️');
            return message.reply(`✏️ 오늘의 일기 제목이 **"${inputTitle}"**(으)로 설정되었습니다!`);
        }
    }

    // 사진 업로드 감지[cite: 3, 5]
    if (message.attachments.size > 0) {
        const uploaderNickname = message.member.displayName;
        const comment = message.content || ""; 

        for (const attachment of message.attachments.values()) {
            if (attachment.contentType?.startsWith('image/')) {
                try {
                    const fileName = `screenshots/${Date.now()}_${attachment.name}`;
                    const file = bucket.file(fileName);
                    const response = await fetch(attachment.url);
                    const buffer = Buffer.from(await response.arrayBuffer());
                    await file.save(buffer, { contentType: attachment.contentType });
                    await file.makePublic();
                    
                    session.pendingScreenshots.push({
                        url: file.publicUrl(),
                        user: uploaderNickname,
                        comment: comment
                    });
                    message.react('✅'); 
                } catch (error) { console.error('❌ 사진 업로드 오류:', error); }
            }
        }
    }
});

// 🎮 게임 아이콘 감지[cite: 3, 5]
client.on('presenceUpdate', (oldPresence, newPresence) => {
    if (!newPresence || newPresence.user.bot) return;
    const member = newPresence.member;
    if (!member) return;
    
    const username = member.user.username;
    const channelId = member.voice?.channelId;

    if (!channelId || !activeSessions.has(channelId)) return;
    const session = activeSessions.get(channelId);
    const activity = newPresence.activities.find(a => a.type === 0);

    if (activity) {
        const gameName = activity.name;
        let iconURL = activity.assets ? activity.assets.largeImageURL({ format: 'png', size: 512 }) : null;

        if (!session.gameLogs[gameName]) {
            session.gameLogs[gameName] = { totalPlayTime: 0, players: new Set(), activeStartTime: {}, iconURL: iconURL };
        } else if (!session.gameLogs[gameName].iconURL && iconURL) {
            session.gameLogs[gameName].iconURL = iconURL;
        }

        if (!session.gameLogs[gameName].activeStartTime[username]) {
            session.gameLogs[gameName].activeStartTime[username] = Date.now();
            session.gameLogs[gameName].players.add(username);
        }
    }
});

client.login(process.env.DISCORD_TOKEN);