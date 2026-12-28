import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Radio, Heart, MessageCircle, User, Settings } from 'lucide-react';

import ProfileCard from '@/components/dating/ProfileCard';
import RadarView from '@/components/dating/RadarView';
import IntentSelector from '@/components/dating/IntentSelector';
import MatchPopup from '@/components/dating/MatchPopup';
import ChatList from '@/components/dating/ChatList';
import ChatView from '@/components/dating/ChatView';
import ProfileSetup from '@/components/dating/ProfileSetup';

const TABS = [
  { id: 'browse', icon: Heart, label: 'Odkrywaj' },
  { id: 'radar', icon: Radio, label: 'Radar' },
  { id: 'chats', icon: MessageCircle, label: 'Czaty' },
  { id: 'profile', icon: User, label: 'Profil' },
];

export default function Dating() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('browse');
  const [currentProfileIndex, setCurrentProfileIndex] = useState(0);
  const [showMatch, setShowMatch] = useState(false);
  const [matchedUser, setMatchedUser] = useState(null);
  const [isFromRadar, setIsFromRadar] = useState(false);
  const [selectedChat, setSelectedChat] = useState(null);
  const [isRadarOn, setIsRadarOn] = useState(false);

  // Fetch current user
  const { data: currentUser } = useQuery({
    queryKey: ['currentUser'],
    queryFn: () => base44.auth.me(),
  });

  // Fetch or create profile
  const { data: myProfile, isLoading: profileLoading } = useQuery({
    queryKey: ['myProfile'],
    queryFn: async () => {
      const profiles = await base44.entities.UserProfile.filter({ created_by: currentUser?.email });
      return profiles[0] || null;
    },
    enabled: !!currentUser,
  });

  // Fetch all profiles for browsing
  const { data: allProfiles = [] } = useQuery({
    queryKey: ['allProfiles'],
    queryFn: () => base44.entities.UserProfile.list(),
    enabled: !!myProfile,
  });

  // Fetch likes I've made
  const { data: myLikes = [] } = useQuery({
    queryKey: ['myLikes'],
    queryFn: async () => {
      return base44.entities.Like.filter({ from_user_id: myProfile?.id });
    },
    enabled: !!myProfile,
  });

  // Fetch my matches
  const { data: matches = [] } = useQuery({
    queryKey: ['matches'],
    queryFn: async () => {
      const m1 = await base44.entities.Match.filter({ user1_id: myProfile?.id });
      const m2 = await base44.entities.Match.filter({ user2_id: myProfile?.id });
      return [...m1, ...m2].filter(m => m.status !== 'unmatched');
    },
    enabled: !!myProfile,
  });

  // Fetch messages for selected chat
  const { data: chatMessages = [] } = useQuery({
    queryKey: ['messages', selectedChat?.id],
    queryFn: () => base44.entities.Message.filter({ match_id: selectedChat?.id }),
    enabled: !!selectedChat,
    refetchInterval: 3000,
  });

  // Filter profiles (exclude self and already liked)
  const likedIds = new Set(myLikes.map(l => l.to_user_id));
  const profilesToShow = allProfiles.filter(p => 
    p.id !== myProfile?.id && 
    !likedIds.has(p.id) &&
    myProfile?.looking_for?.includes(p.gender)
  );

  // Nearby users for radar (simulate - in real app would use geolocation)
  const nearbyUsers = allProfiles.filter(p => 
    p.id !== myProfile?.id && 
    p.is_visible_on_radar && 
    p.current_intent !== 'offline'
  );

  // Build profiles map for chat
  const profilesMap = {};
  allProfiles.forEach(p => { profilesMap[p.id] = p; });

  // Mutations
  const saveProfile = useMutation({
    mutationFn: async (data) => {
      if (myProfile?.id) {
        return base44.entities.UserProfile.update(myProfile.id, data);
      }
      return base44.entities.UserProfile.create(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myProfile'] });
      setActiveTab('browse');
    },
  });

  const createLike = useMutation({
    mutationFn: async ({ toUserId, isSuper }) => {
      // Check if they already liked us
      const theirLikes = await base44.entities.Like.filter({ 
        from_user_id: toUserId, 
        to_user_id: myProfile.id 
      });
      
      await base44.entities.Like.create({
        from_user_id: myProfile.id,
        to_user_id: toUserId,
        is_super_like: isSuper || false,
      });

      // If mutual like, create match
      if (theirLikes.length > 0) {
        const icebreakers = [
          "Gdybyś mógł/mogła teleportować się w jedno miejsce, gdzie by to było?",
          "Kawa czy herbata? ☕",
          "Jaki był ostatni film który Cię zachwycił?",
        ];
        await base44.entities.Match.create({
          user1_id: myProfile.id,
          user2_id: toUserId,
          status: 'matched',
          started_from: 'browse',
          icebreaker_question: icebreakers[Math.floor(Math.random() * icebreakers.length)],
        });
        setMatchedUser(profilesMap[toUserId]);
        setIsFromRadar(false);
        setShowMatch(true);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myLikes'] });
      queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });

  const sendPing = useMutation({
    mutationFn: async (targetUser) => {
      // In real app - notify target user
      // For demo - simulate immediate match
      const icebreakers = [
        "Co Cię tu dziś sprowadza?",
        "Hej! Co robisz w okolicy?",
        "Widzę że jesteś blisko - kawy?",
      ];
      await base44.entities.Match.create({
        user1_id: myProfile.id,
        user2_id: targetUser.id,
        status: 'matched',
        started_from: 'radar',
        icebreaker_question: icebreakers[Math.floor(Math.random() * icebreakers.length)],
      });
      setMatchedUser(targetUser);
      setIsFromRadar(true);
      setShowMatch(true);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });

  const sendMessage = useMutation({
    mutationFn: async (content) => {
      return base44.entities.Message.create({
        match_id: selectedChat.id,
        sender_id: myProfile.id,
        content,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['messages', selectedChat?.id] });
    },
  });

  const revealProfile = useMutation({
    mutationFn: async (match) => {
      const updateField = match.user1_id === myProfile.id ? 'user1_revealed' : 'user2_revealed';
      return base44.entities.Match.update(match.id, { [updateField]: true });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['matches'] });
    },
  });

  const updateIntent = useMutation({
    mutationFn: async (intent) => {
      return base44.entities.UserProfile.update(myProfile.id, { 
        current_intent: intent,
        is_visible_on_radar: intent !== 'offline',
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myProfile'] });
    },
  });

  // Handlers
  const handleLike = () => {
    if (profilesToShow[currentProfileIndex]) {
      createLike.mutate({ toUserId: profilesToShow[currentProfileIndex].id });
      setCurrentProfileIndex(prev => prev + 1);
    }
  };

  const handlePass = () => {
    setCurrentProfileIndex(prev => prev + 1);
  };

  const handleSuperLike = () => {
    if (profilesToShow[currentProfileIndex]) {
      createLike.mutate({ toUserId: profilesToShow[currentProfileIndex].id, isSuper: true });
      setCurrentProfileIndex(prev => prev + 1);
    }
  };

  // Show profile setup if no profile exists
  if (!profileLoading && !myProfile) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <ProfileSetup onSave={(data) => saveProfile.mutate(data)} />
      </div>
    );
  }

  // Loading
  if (profileLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
          className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full"
        />
      </div>
    );
  }

  // Chat view
  if (selectedChat) {
    const otherUserId = selectedChat.user1_id === myProfile.id ? selectedChat.user2_id : selectedChat.user1_id;
    const otherProfile = profilesMap[otherUserId];
    const isRevealed = (selectedChat.user1_id === myProfile.id && selectedChat.user2_revealed) ||
                       (selectedChat.user2_id === myProfile.id && selectedChat.user1_revealed);
    const hasRevealed = (selectedChat.user1_id === myProfile.id && selectedChat.user1_revealed) ||
                        (selectedChat.user2_id === myProfile.id && selectedChat.user2_revealed);

    return (
      <div className="h-screen bg-background text-foreground">
        <ChatView
          match={selectedChat}
          otherProfile={otherProfile}
          messages={chatMessages}
          currentUserId={myProfile.id}
          onSend={(content) => sendMessage.mutate(content)}
          onBack={() => setSelectedChat(null)}
          onReveal={() => revealProfile.mutate(selectedChat)}
          isRevealed={isRevealed}
          hasRevealed={hasRevealed}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      {/* Header */}
      <div className="bg-background/90 backdrop-blur-lg border-b border-primary/20 sticky top-0 z-40">
        <div className="max-w-lg mx-auto px-4 py-4">
          <h1 className="font-heading text-3xl text-primary tracking-wide">
            💕 Spark
          </h1>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-lg mx-auto px-4 py-6">
        <AnimatePresence mode="wait">
          {activeTab === 'browse' && (
            <motion.div
              key="browse"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="flex flex-col items-center"
            >
              {/* My current mood/intent quick-picker */}
              {myProfile && (
                <div className="w-full max-w-sm mb-4">
                  <p className="text-xs text-gray-400 mb-2 font-medium">Twój aktualny nastrój:</p>
                  <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                    {[
                      { id: 'rozmowa', emoji: '💬', label: 'Rozmowa' },
                      { id: 'kawa_teraz', emoji: '☕', label: 'Kawa' },
                      { id: 'spacer', emoji: '🚶', label: 'Spacer' },
                      { id: 'znajomosc', emoji: '👋', label: 'Znajomość' },
                      { id: 'zwiazek', emoji: '❤️', label: 'Związek' },
                    ].map((opt) => (
                      <motion.button
                        key={opt.id}
                        whileTap={{ scale: 0.93 }}
                        onClick={() => updateIntent.mutate(opt.id)}
                        className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                          myProfile.current_intent === opt.id
                            ? 'bg-primary border-primary text-primary-foreground shadow'
                            : 'bg-card border-primary/20 text-muted-foreground hover:border-primary/60'
                        }`}
                      >
                        <span>{opt.emoji}</span>
                        {opt.label}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {profilesToShow[currentProfileIndex] ? (
                <div className="relative w-full max-w-sm h-[560px]">
                  <ProfileCard
                    profile={profilesToShow[currentProfileIndex]}
                    onLike={handleLike}
                    onPass={handlePass}
                    onSuperLike={handleSuperLike}
                    drag
                  />
                </div>
              ) : (
                <div className="text-center py-16">
                  <div className="text-6xl mb-4">🔍</div>
                  <h3 className="font-heading text-xl text-foreground mb-2">
                    Brak nowych profili
                  </h3>
                  <p className="text-muted-foreground">
                    Sprawdź później lub włącz radar!
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === 'radar' && (
            <motion.div
              key="radar"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="space-y-6"
            >
              <IntentSelector
                selected={myProfile?.current_intent}
                onChange={(intent) => updateIntent.mutate(intent)}
              />
              
              <RadarView
                nearbyUsers={nearbyUsers}
                onPing={(user) => sendPing.mutate(user)}
                isRadarOn={isRadarOn && myProfile?.current_intent !== 'offline'}
                onToggleRadar={() => setIsRadarOn(!isRadarOn)}
              />
            </motion.div>
          )}

          {activeTab === 'chats' && (
            <motion.div
              key="chats"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="bg-card border border-primary/20 rounded-2xl shadow-lg overflow-hidden"
            >
              <ChatList
                matches={matches}
                profiles={profilesMap}
                currentUserId={myProfile?.id}
                onSelectChat={setSelectedChat}
                onRevealProfile={(match) => revealProfile.mutate(match)}
              />
            </motion.div>
          )}

          {activeTab === 'profile' && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              <ProfileSetup
                existingProfile={myProfile}
                onSave={(data) => saveProfile.mutate(data)}
                onCancel={() => setActiveTab('browse')}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-background/95 backdrop-blur border-t border-primary/20 shadow-lg">
        <div className="max-w-lg mx-auto flex">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            const hasNotification = tab.id === 'chats' && matches.length > 0;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 py-4 flex flex-col items-center gap-1 transition-colors relative ${
                  isActive ? 'text-primary' : 'text-muted-foreground'
                }`}
              >
                <Icon className="w-6 h-6" />
                <span className="text-xs font-medium">{tab.label}</span>
                {hasNotification && (
                  <span className="absolute top-3 right-1/4 w-2 h-2 bg-primary rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Match popup */}
      <MatchPopup
        isOpen={showMatch}
        onClose={() => setShowMatch(false)}
        matchedUser={matchedUser}
        isFromRadar={isFromRadar}
        onSendMessage={() => {
          setShowMatch(false);
          setActiveTab('chats');
        }}
      />
    </div>
  );
}