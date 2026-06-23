import React from 'react';
import { motion } from 'framer-motion';
import { MapPin, Heart, Sparkles } from 'lucide-react';
import { Badge } from "@/components/ui/badge";

const intentLabels = {
  kawa_teraz: { label: '☕ Kawa teraz', color: 'bg-amber-500', desc: 'Szuka kogoś na kawę teraz' },
  spacer: { label: '🚶 Spacer', color: 'bg-green-500', desc: 'Chętnie pójdzie na spacer' },
  rozmowa: { label: '💬 Rozmowa', color: 'bg-blue-500', desc: 'Szuka niezobowiązującej rozmowy' },
  znajomosc: { label: '👋 Znajomość', color: 'bg-purple-500', desc: 'Otwarta/y na nowe znajomości' },
  zwiazek: { label: '❤️ Związek', color: 'bg-pink-500', desc: 'Szuka poważnego związku' },
  offline: { label: '😴 Offline', color: 'bg-gray-400', desc: 'Teraz niedostępna/y' },
};

export default function ProfileCard({ profile, onLike, onPass, onSuperLike, style, drag }) {
  const intent = intentLabels[profile.current_intent] || intentLabels.offline;

  return (
    <motion.div
      style={style}
      drag={drag ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={(e, { offset, velocity }) => {
        if (offset.x > 100) onLike?.();
        else if (offset.x < -100) onPass?.();
      }}
      whileDrag={{ cursor: 'grabbing' }}
      className="absolute w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden cursor-grab"
    >
      {/* Photo */}
      <div className="relative h-[450px] bg-gradient-to-br from-pink-100 to-purple-100">
        {profile.photos?.[0] ? (
          <img 
            src={profile.photos[0]} 
            alt={profile.display_name}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-8xl">{profile.avatar_emoji || '👤'}</span>
          </div>
        )}
        
        {/* Gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        
        {/* Intent badge */}
        <div className="absolute top-4 left-4">
          <Badge className={`${intent.color} text-white px-3 py-1 text-sm`}>
            {intent.label}
          </Badge>
        </div>

        {/* Info */}
        <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-3xl font-bold">{profile.display_name}, {profile.age}</h2>
              {profile.location && (
                <p className="flex items-center gap-1 text-white/80 mt-1">
                  <MapPin className="w-4 h-4" />
                  {profile.location}
                </p>
              )}
            </div>
          </div>
          
          {profile.bio && (
            <p className="mt-3 text-white/90 line-clamp-2">{profile.bio}</p>
          )}

          {/* Interests */}
          {profile.interests?.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {profile.interests.slice(0, 4).map((interest, i) => (
                <Badge key={i} variant="secondary" className="bg-white/20 text-white border-0">
                  {interest}
                </Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Intent bar */}
      <div className={`${intent.color} px-4 py-2.5 flex items-center gap-2`}>
        <span className="text-white text-base">{intent.label.split(' ')[0]}</span>
        <div>
          <p className="text-white font-semibold text-sm leading-none">{intent.label.split(' ').slice(1).join(' ')}</p>
          <p className="text-white/80 text-xs mt-0.5">{intent.desc}</p>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex justify-center gap-4 p-4 bg-white">
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={onPass}
          className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center text-gray-400 hover:bg-gray-200 transition-colors"
        >
          <span className="text-2xl">✕</span>
        </motion.button>
        
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={onSuperLike}
          className="w-14 h-14 rounded-full bg-blue-100 flex items-center justify-center text-blue-500 hover:bg-blue-200 transition-colors"
        >
          <Sparkles className="w-6 h-6" />
        </motion.button>
        
        <motion.button
          whileHover={{ scale: 1.1 }}
          whileTap={{ scale: 0.9 }}
          onClick={onLike}
          className="w-14 h-14 rounded-full bg-gradient-to-r from-pink-500 to-rose-500 flex items-center justify-center text-white shadow-lg hover:shadow-xl transition-all"
        >
          <Heart className="w-6 h-6" fill="white" />
        </motion.button>
      </div>
    </motion.div>
  );
}