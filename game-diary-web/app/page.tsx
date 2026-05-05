"use client";

import React, { useState, useEffect, useRef } from 'react';
import { db } from "../src/lib/firebase"; 
import { collection, query, orderBy, onSnapshot, doc, updateDoc, arrayUnion } from "firebase/firestore";

/** 
 * 보조 컴포넌트: 다운로드 버튼, 캡션, 하이라이트 슬라이더
 */
const DownloadButton = ({ url, className = "" }: { url: string; className?: string }) => (
  <button 
    onClick={(e) => { e.stopPropagation(); window.open(url, '_blank'); }}
    className={`p-2 bg-white/20 hover:bg-white/40 backdrop-blur-md rounded-full border border-white/20 shadow-lg transition-all cursor-pointer group/dl ${className}`}
  >
    <svg className="w-4 h-4 text-white group-hover/dl:scale-110 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
      <polyline points="7 10 12 15 17 10"></polyline>
      <line x1="12" y1="15" x2="12" y2="3"></line>
    </svg>
  </button>
);

const PhotoCaption = ({ text }: { text: string }) => (
  <div className="mt-0 pt-3 pb-1 px-1 flex gap-2 items-start opacity-90 font-sans text-[#1A1D1F]">
    <div className="w-1 h-3 bg-slate-200 rounded-full mt-0.5 shrink-0" />
    <p className="text-[11px] font-bold text-gray-500 leading-tight tracking-tight">{text}</p>
  </div>
);

const ScreenshotSlider = ({ screenshots, data }: any) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const { scrollLeft, clientWidth } = scrollRef.current;
      const scrollTo = direction === 'left' ? scrollLeft - clientWidth : scrollLeft + clientWidth;
      scrollRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };
  if (!screenshots || screenshots.length === 0) return null;

  return (
    <div className="relative group/slider mt-2 mb-4 font-sans text-[#1A1D1F]">
      <p className="text-[9px] font-black text-gray-300 uppercase tracking-widest mb-3 px-1">게임 하이라이트</p>
      <button onClick={() => scroll('left')} className="absolute left-0 top-1/2 -translate-y-1/2 z-20 w-8 h-8 bg-white/90 backdrop-blur-md rounded-full shadow-lg border border-slate-100 flex items-center justify-center -ml-4 opacity-0 group-hover/slider:opacity-100 transition-all hover:bg-white cursor-pointer"><svg className="w-4 h-4 text-gray-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg></button>
      <button onClick={() => scroll('right')} className="absolute right-0 top-1/2 -translate-y-1/2 z-20 w-8 h-8 bg-white/90 backdrop-blur-md rounded-full shadow-lg border border-slate-100 flex items-center justify-center -mr-4 opacity-0 group-hover/slider:opacity-100 transition-all hover:bg-white cursor-pointer"><svg className="w-4 h-4 text-gray-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg></button>
      <div ref={scrollRef} className="flex gap-5 overflow-x-auto pb-4 scrollbar-hide snap-x snap-mandatory px-1 font-sans">
        {screenshots.map((shot: any, idx: number) => {
          const uploaderId = Object.keys(data.displayNames || {}).find(key => data.displayNames[key] === shot.user) || shot.user;
          const profileImage = data.profileImages?.[uploaderId] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${uploaderId}&backgroundColor=f0f2f5`;

          return (
            <div key={idx} className="relative shrink-0 w-72 snap-start flex flex-col group/unit font-sans">
              <div className="bg-slate-50/30 p-2 rounded-[1.8rem] border border-transparent group-hover/unit:border-slate-100 group-hover/unit:bg-white transition-all duration-300">
                <div className="relative aspect-video rounded-2xl overflow-hidden border border-slate-100 shadow-sm group/shot">
                  <img src={shot.url} alt="하이라이트" className="w-full h-full object-cover transition-transform duration-500 group-hover/shot:scale-105" />
                  <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-1 bg-[#1E1F22]/80 backdrop-blur-md rounded-full border border-white/10 shadow-lg font-sans">
                    <div className="w-4 h-4 rounded-full overflow-hidden border border-white/20 bg-[#EB459E]"><img src={profileImage} alt="" className="w-full h-full object-cover" /></div>
                    <span className="text-[9px] font-bold text-[#DBDEE1]">{shot.user}</span>
                  </div>
                  <DownloadButton url={shot.url} className="absolute top-2 right-2 opacity-0 group-hover/shot:opacity-100 translate-x-2 group-hover/shot:translate-x-0 transition-all duration-300" />
                </div>
                {shot.comment && <PhotoCaption text={shot.comment} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** 
 * 게임별 댓글 입력 컴포넌트 (🌟 실제 등록 기능 추가)
 */
const GameCommentInput = ({ sessionId, gameTitle, currentUser, data }: any) => {
  const [text, setText] = useState("");

  const handleSubmit = async () => {
    if (!text.trim()) return;

    try {
      const sessionRef = doc(db, "sessions", sessionId);
      // 기존 게임 배열에서 해당 게임을 찾아 댓글을 추가하는 로직
      // (주의: Firestore 배열 내 객체 수정은 전체 배열을 갈아끼워야 하므로 단순화하여 처리하거나 
      //  봇이 저장하는 데이터 구조에 맞춰 전체 games 배열을 업데이트합니다.)
      const updatedGames = data.games.map((g: any) => {
        if (g.title === gameTitle) {
          return {
            ...g,
            comments: [...(g.comments || []), { user: currentUser, text: text.trim() }]
          };
        }
        return g;
      });

      await updateDoc(sessionRef, { games: updatedGames });
      setText("");
    } catch (err) {
      console.error("댓글 등록 실패:", err);
      alert("댓글 등록에 실패했습니다.");
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="mt-2 flex items-center gap-3 p-2 bg-white rounded-2xl border border-slate-100 shadow-inner group/input font-sans">
      <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 border border-slate-50">
        <img src={data.profileImages?.[currentUser] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${currentUser}`} alt="" className="w-full h-full" />
      </div>
      <input 
        type="text" 
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="이 게임에 대한 한줄평을 남겨주세요..." 
        className="flex-1 bg-transparent border-none outline-none text-[11px] font-bold text-gray-500 placeholder:text-gray-300"
      />
      <button 
        onClick={handleSubmit}
        className={`text-[10px] font-black px-3 py-1 rounded-full transition-opacity cursor-pointer ${text.trim() ? 'bg-[#1A1D1F] text-white opacity-100' : 'bg-[#F0F2F5] text-[#1A1D1F] opacity-0 group-hover/input:opacity-100'}`}
      >
        등록
      </button>
    </div>
  );
};

/** 
 * 메인 일기 카드 컴포넌트
 */
const DiaryCard = ({ data, playersSet, sessionId }: any) => {
  const [isParticipantsExpanded, setIsParticipantsExpanded] = useState(false);
  const [localUnclassified, setLocalUnclassified] = useState(data.unclassifiedScreenshots || []);

  useEffect(() => {
    setLocalUnclassified(data.unclassifiedScreenshots || []);
  }, [data]);

  const moveImageToGame = async (imgUrl: string, gameTitle: string) => {
    const imgToMove = localUnclassified.find((item: any) => item.url === imgUrl);
    if (!imgToMove) return;

    try {
      const sessionRef = doc(db, "sessions", sessionId);
      // 로컬 스크린샷 필터링 (동기화)
      const newScreenshots = data.unclassifiedScreenshots.filter((s: any) => s.url !== imgUrl);
      
      // 해당 게임의 screenshots 배열에 추가
      const newGames = data.games.map((g: any) => {
        if (g.title === gameTitle) {
          return { ...g, screenshots: [...(g.screenshots || []), imgToMove] };
        }
        return g;
      });

      await updateDoc(sessionRef, { 
        screenshots: newScreenshots,
        games: newGames
      });
    } catch (err) {
      console.error("이동 실패:", err);
    }
  };

  const handleShare = () => {
    const shareText = `${data.date} 게임 일기: ${data.sessionTitle}`;
    const textArea = document.createElement("textarea");
    textArea.value = `${window.location.href} - ${shareText}`;
    document.body.appendChild(textArea);
    textArea.select();
    try {
      document.execCommand('copy');
      alert("일기 링크가 복사되었습니다!");
    } catch (err) { console.error('복사 실패', err); }
    document.body.removeChild(textArea);
  };

  return (
    <article className="bg-white/70 backdrop-blur-md border border-white p-8 md:p-12 rounded-[3rem] shadow-[0_20px_50px_rgb(0,0,0,0.05)] mb-10 font-sans text-[#1A1D1F]">
      <div className="flex flex-col gap-6 mb-10">
        <div className="flex items-center justify-between font-sans">
          <div className="flex items-center gap-4">
            <span className="font-black bg-[#1A1D1F] text-white px-3 py-1 rounded-full uppercase tracking-tighter shrink-0 text-xs font-sans">{data.date}</span>
            <h2 className="font-black tracking-tight text-2xl font-sans">{data.sessionTitle}</h2>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <button className="p-2.5 bg-[#F0F2F5] hover:bg-[#E2E8F0] rounded-full transition-all border border-slate-200 cursor-pointer" title="제목 수정">
              <svg className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
              </svg>
            </button>
            <button onClick={handleShare} className="p-2.5 bg-[#F0F2F5] hover:bg-[#E2E8F0] rounded-full transition-all border border-slate-200 cursor-pointer" title="일기 공유">
              <svg className="w-4 h-4 text-gray-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"></path>
                <polyline points="16 6 12 2 8 6"></polyline>
                <line x1="12" y1="2" x2="12" y2="15"></line>
              </svg>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-4 bg-slate-50/50 p-5 rounded-[2rem] border border-slate-100/50 transition-all hover:bg-white hover:shadow-md">
          <div className="flex items-center gap-8">
            <div className="flex flex-col border-r border-slate-200 pr-8 shrink-0">
              <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-none mb-1.5 font-sans">총 대화 시간</span>
              <div className="flex items-baseline gap-1 text-[#1A1D1F]"><span className="text-xl font-black font-sans">{data.totalDurationMin}</span><span className="text-[10px] font-bold text-gray-400 font-sans">분</span></div>
            </div>
            <div className="flex flex-col">
              <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest leading-none mb-2 font-sans px-0.5">함께한 친구들</span>
              <div className="flex items-center gap-3">
                <div className="flex -space-x-2.5 font-sans">
                  {data.participants.slice(0, 4).map((p: string, i: number) => (
                    <div key={p} className="w-8 h-8 rounded-full border-2 border-white bg-slate-100 overflow-hidden shadow-sm font-sans" style={{ zIndex: 10 - i }}>
                      <img src={data.profileImages?.[p] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${p}&backgroundColor=f0f2f5`} alt={p} className="w-full h-full object-cover" />
                    </div>
                  ))}
                  {data.participants.length > 4 && <div className="w-8 h-8 rounded-full border-2 border-white bg-[#1A1D1F] text-white flex items-center justify-center text-[9px] font-black z-0 shadow-sm font-sans">+{data.participants.length - 4}</div>}
                </div>
                <button onClick={() => setIsParticipantsExpanded(!isParticipantsExpanded)} className={`p-1.5 rounded-full transition-all cursor-pointer ${isParticipantsExpanded ? 'bg-[#1A1D1F] text-white rotate-180' : 'bg-white text-gray-400 border border-slate-100 shadow-sm'}`}><svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></button>
              </div>
            </div>
          </div>
          {isParticipantsExpanded && (
            <div className="pt-4 mt-2 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-3 font-sans">
              {data.participants.map((p: string) => (
                <div key={p} className={`flex items-center gap-2.5 p-1.5 pr-3 rounded-2xl border transition-all ${playersSet.has(p) ? 'bg-yellow-50 border-yellow-200/50 text-yellow-800' : 'bg-white border-slate-100 text-gray-400'}`}>
                  <div className="w-7 h-7 rounded-full overflow-hidden border border-white shadow-sm shrink-0 font-sans">
                    <img src={data.profileImages?.[p] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${p}&backgroundColor=f0f2f5`} alt={p} className="w-full h-full object-cover" />
                  </div>
                  <div className="flex flex-col min-w-0 font-sans"><span className="text-[11px] font-black truncate leading-none mb-0.5 font-sans">{data.displayNames[p] || p}</span><span className="text-[8px] font-bold uppercase tracking-tighter opacity-60 font-sans">{playersSet.has(p) ? 'Playing' : 'Spectating'}</span></div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 mb-16 font-sans">
        <p className="text-[9px] font-black uppercase tracking-widest text-gray-300 px-1 font-sans">플레이 기록</p>
        {data.games.map((game: any, i: number) => (
          <div key={i} className="group relative bg-white border border-slate-100 shadow-sm p-6 rounded-[2rem] font-sans">
            <div className="flex flex-col md:flex-row justify-between gap-6 mb-8 font-sans">
              <div className="flex gap-4 text-[#1A1D1F] font-sans">
                <div className="flex flex-col items-center shrink-0 justify-center font-sans"><div className="w-16 h-16 rounded-xl bg-[#F8F9FA] flex items-center justify-center border border-slate-100 shadow-inner overflow-hidden font-sans">{game.iconURL ? <img src={game.iconURL} alt="" className="w-full h-full object-contain" /> : <span className="text-2xl font-sans">🕹️</span>}</div></div>
                <div className="font-sans">
                  <h4 className="font-black tracking-tight mb-3 uppercase text-lg font-sans">{game.title}</h4>
                  <div className="flex flex-wrap gap-x-3 gap-y-2 font-sans">
                    {game.players?.map((player: string) => (
                      <div key={player} className="flex items-center gap-2 bg-[#1E1F22] px-2 py-1 rounded-full shadow-sm text-[#DBDEE1] font-sans">
                        <div className="w-5 h-5 rounded-full overflow-hidden border border-white/10 font-sans">
                          <img src={data.profileImages?.[player] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${player}`} alt="" className="w-full h-full object-cover" />
                        </div>
                        <span className="text-[10px] font-bold font-sans">{data.displayNames[player] || player}</span>
                        <span className="text-[10px] font-black text-[#949BA4] ml-1 font-sans">{game.playTimeMin}분</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="md:text-right shrink-0 flex flex-col justify-center font-sans text-[#1A1D1F]"><div className="text-[9px] font-black text-gray-400 uppercase mb-0.5 font-sans">총 플레이 시간</div><div className="font-black text-[#1A1D1F] text-2xl font-sans">{game.playTimeMin}분</div></div>
            </div>
            
            <ScreenshotSlider screenshots={game.gameScreenshots || game.screenshots} data={data} />

            <div className="mt-2 pt-4 border-t border-slate-50 font-sans text-[#1A1D1F]">
              <p className="text-[9px] font-black text-gray-300 uppercase tracking-widest mb-3 px-1 font-sans">게임 한줄평</p>
              <div className="space-y-2 font-sans">
                {game.comments && game.comments.map((comm: any, idx: number) => (
                  <div key={idx} className="flex items-start gap-3 p-2 bg-[#F8F9FA] rounded-2xl border border-white font-sans">
                    <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 mt-0.5 border border-white shadow-sm font-sans">
                      <img src={data.profileImages?.[comm.user] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${comm.user}`} alt="" className="w-full h-full object-cover" />
                    </div>
                    <div className="flex flex-col font-sans">
                      <span className="text-[10px] font-black text-gray-400 leading-none mb-1 font-sans">{data.displayNames[comm.user] || comm.user}</span>
                      <p className="text-[11px] font-bold leading-snug font-sans">{comm.text}</p>
                    </div>
                  </div>
                ))}
                
                {/* 🌟 봇의 첫번째 참가자를 현재 사용자로 가정하여 댓글 입력창 렌더링 */}
                <GameCommentInput 
                  sessionId={sessionId} 
                  gameTitle={game.title} 
                  currentUser={data.participants[0]} 
                  data={data}
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-6 font-sans text-[#1A1D1F]">
        <div className="flex items-center justify-between px-1 font-sans text-[#1A1D1F]"><p className="text-[9px] font-black uppercase tracking-widest text-gray-300 font-sans">분류되지 않은 순간들</p></div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 font-sans">
          {localUnclassified.map((snap: any) => {
            const uploaderId = Object.keys(data.displayNames || {}).find(key => data.displayNames[key] === snap.user) || snap.user;
            const profileImg = data.profileImages?.[uploaderId] || `https://api.dicebear.com/7.x/adventurer/svg?seed=${uploaderId}`;
            return (
              <div key={snap.url} className="bg-white p-4 rounded-[2.5rem] border border-slate-50 shadow-sm relative group/snap-unit font-sans transition-all hover:shadow-md">
                <div className="relative aspect-video rounded-[1.8rem] overflow-hidden border border-slate-100 shadow-inner group/snap font-sans">
                  <img src={snap.url} alt="" className="w-full h-full object-cover transition-transform group-hover/snap:scale-105" />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5 px-2 py-1 bg-[#1E1F22]/90 rounded-full border border-white/10 shadow-xl font-sans">
                    <div className="w-4 h-4 rounded-full overflow-hidden border border-white/20 font-sans"><img src={profileImg} alt="" className="w-full h-full object-cover" /></div>
                    <span className="text-[9px] font-bold text-[#DBDEE1] font-sans">{snap.user}</span>
                  </div>
                  <div className="absolute bottom-3 left-3 opacity-0 group-hover/snap:opacity-100 transition-all font-sans">
                    <select 
                      onChange={(e) => moveImageToGame(snap.url, e.target.value)} 
                      className="bg-[#1E1F22]/90 text-white text-[9px] font-black px-3 py-1.5 rounded-full border border-white/10 shadow-xl outline-none cursor-pointer hover:bg-black font-sans"
                      defaultValue=""
                    >
                      <option value="" disabled>게임 선택하여 이동</option>
                      {data.games.map((g: any) => (<option key={g.title} value={g.title}>{g.title}</option>))}
                    </select>
                  </div>
                  <DownloadButton url={snap.url} className="absolute top-3 right-3 opacity-0 group-hover/snap:opacity-100 transition-all font-sans" />
                </div>
                {snap.comment && <PhotoCaption text={snap.comment} />}
              </div>
            );
          })}
          <div className="group/upload cursor-pointer h-full min-h-[220px] bg-slate-50/50 border-2 border-dashed border-slate-200 rounded-[2.5rem] flex flex-col items-center justify-center gap-4 transition-all hover:bg-white hover:border-slate-300 font-sans">
            <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center text-slate-400 font-sans"><svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg></div>
            <p className="text-xs font-black text-slate-400 font-sans">스크린샷 업로드</p>
          </div>
        </div>
      </div>
    </article>
  );
};

export default function Home() {
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(collection(db, "sessions"), orderBy("startTime", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(doc => {
        const d = doc.data();
        return {
          id: doc.id,
          date: d.startTime?.seconds ? new Date(d.startTime.seconds * 1000).toLocaleDateString() : "DATE UNKNOWN",
          channelName: d.channelName,
          sessionTitle: d.sessionTitle || `#${d.channelName} 기록`,
          serverName: d.guildName || "연동된 서버",
          serverIconURL: d.guildIcon || `https://api.dicebear.com/7.x/identicon/svg?seed=${d.guildName}`,
          totalDurationMin: d.totalDurationMin || 0,
          participants: d.participants || [],
          displayNames: d.displayNames || {},
          profileImages: d.profileImages || {},
          games: d.games || [],
          unclassifiedScreenshots: d.screenshots || []
        };
      });
      setSessions(list);
      if (list.length > 0 && !selectedId) setSelectedId(list[0].id);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [selectedId]);

  if (loading) return <div className="min-h-screen flex items-center justify-center font-black bg-[#F0F2F5] text-[#1A1D1F] font-sans">LOADING DIARY...</div>;
  if (sessions.length === 0) return (
    <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5] text-[#1A1D1F] font-sans">
      <div className="bg-white p-12 rounded-[3rem] shadow-sm text-center border border-slate-100 font-sans">
        <p className="text-xl font-black text-[#1A1D1F] mb-2 font-sans">아직 기록이 없습니다.</p>
        <p className="text-sm font-bold text-gray-400 font-sans">봇이 디스코드 채널에서 활동을 감지할 때까지 기다려주세요.</p>
      </div>
    </div>
  );

  const current = sessions.find(s => s.id === selectedId) || sessions[0];
  const playedUsers = new Set(current?.games.flatMap((g: any) => g.players || []));

  return (
    <div className="flex min-h-screen bg-[#F0F2F5] text-[#1A1D1F] font-sans overflow-hidden font-sans">
      <nav className="w-16 bg-[#1A1D1F] flex flex-col items-center py-6 gap-8 shrink-0 font-sans">
        <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center text-white font-black text-xl font-sans">G</div>
        <div className="mt-auto w-10 h-10 rounded-full border-2 border-white/20 overflow-hidden font-sans shadow-lg">
          <img src={`https://api.dicebear.com/7.x/adventurer/svg?seed=yongmyeong&backgroundColor=b6e3f4`} alt="" className="w-full h-full" />
        </div>
      </nav>

      <aside className="w-72 bg-[#F8F9FA] border-r border-[#E2E8F0] p-6 flex flex-col gap-6 font-sans">
        <div className="space-y-3 font-sans">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-wider px-1 font-sans">참여중인 서버</p>
          <div className="flex items-center gap-3 p-2 bg-white rounded-2xl border border-slate-100 shadow-sm font-sans transition-all hover:shadow-md">
            <div className="w-10 h-10 rounded-2xl bg-white flex items-center justify-center border border-slate-100 shadow-inner overflow-hidden font-sans shrink-0">
              <img src={current?.serverIconURL} alt="" className="w-7 h-7" />
            </div>
            <div className="flex flex-col overflow-hidden font-sans">
              <span className="text-[13px] font-bold text-gray-700 truncate font-sans">{current?.serverName}</span>
              <span className="text-[10px] font-medium text-green-500 flex items-center gap-1.5 font-sans"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse font-sans" />연동됨</span>
            </div>
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0 font-sans">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4 px-1 font-sans">이전 일기 기록 ({sessions.length})</p>
          <div className="space-y-2 overflow-y-auto pr-2 scrollbar-hide font-sans">
            {sessions.map(s => (
              <button 
                key={s.id} 
                onClick={() => setSelectedId(s.id)} 
                className={`w-full text-left p-3 rounded-2xl border transition-all group font-sans ${selectedId === s.id ? 'bg-white border-[#1A1D1F]/10 shadow-md translate-x-1' : 'bg-transparent border-transparent hover:bg-white/50 grayscale hover:grayscale-0'}`}
              >
                <div className="flex items-start gap-3 font-sans">
                  <div className={`w-1.5 h-8 rounded-full transition-all font-sans ${selectedId === s.id ? 'bg-[#1A1D1F]' : 'bg-slate-200 group-hover:bg-slate-300'}`} />
                  <div className="flex flex-col min-w-0 font-sans">
                    <span className="text-[9px] font-black text-gray-400 uppercase mb-1 font-sans">{s.date}</span>
                    <span className={`text-[12px] font-bold truncate leading-tight transition-colors font-sans ${selectedId === s.id ? 'text-[#1A1D1F]' : 'text-gray-500'}`}>{s.sessionTitle}</span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section className="flex-1 overflow-y-auto p-6 md:p-8 font-sans text-[#1A1D1F]">
        <header className="flex justify-between items-center mb-6 font-sans">
          <div className="flex items-center gap-4 p-2 pr-6 bg-[#1E1F22] rounded-[1.5rem] shadow-xl border border-white/10 cursor-default font-sans">
            <div className="w-12 h-12 rounded-2xl bg-[#313338] flex items-center justify-center border border-white/5 overflow-hidden font-sans shrink-0">
              <img src={current?.serverIconURL} alt="" className="w-9 h-9" />
            </div>
            <div className="flex flex-col font-sans">
              <span className="text-[14px] font-black text-[#DBDEE1] uppercase tracking-tight font-sans">{current?.serverName}</span>
              <div className="flex items-center gap-2 mt-1.5 font-sans"><span className="w-2 h-2 rounded-full bg-green-500 animate-pulse font-sans" /><span className="text-[10px] font-bold text-[#949BA4] uppercase tracking-widest font-sans">실시간 기록 연결중</span></div>
            </div>
          </div>
        </header>
        
        {current && <DiaryCard key={current.id} data={current} playersSet={playedUsers} sessionId={current.id} />}
      </section>
    </div>
  );
}