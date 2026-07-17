import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { X, ImageIcon, Loader2 } from 'lucide-react';

export default function GalleryGrid() {
  const [lightbox, setLightbox] = useState(null);

  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['galleryImages'],
    queryFn: () => base44.entities.ChatMessage.list('-created_date', 200),
  });

  const images = useMemo(
    () => messages.filter((m) => m.image_url),
    [messages]
  );

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="w-7 h-7 animate-spin text-white/40" />
      </div>
    );
  }

  if (images.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 border border-white/10">
          <ImageIcon className="w-7 h-7 text-white/40" />
        </div>
        <p className="text-white/60 font-medium">Brak zdjęć</p>
        <p className="text-sm text-white/40 mt-1 max-w-xs">
          Wyślij zdjęcie w rozmowie z Paulą, a pojawi się tutaj jako część Waszych wspomnień.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="columns-2 sm:columns-3 md:columns-4 gap-3 space-y-3">
        {images.map((img) => (
          <motion.button
            key={img.id}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            whileHover={{ scale: 1.02 }}
            onClick={() => setLightbox(img)}
            className="break-inside-avoid w-full block relative rounded-2xl overflow-hidden border border-white/10 group"
          >
            <img
              src={img.image_url}
              alt="Wspomnienie"
              loading="lazy"
              className="w-full h-auto object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
              <p className="text-xs text-white/80 line-clamp-2 text-left">
                {img.content || 'Wspomnienie'}
              </p>
            </div>
          </motion.button>
        ))}
      </div>

      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightbox(null)}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur flex items-center justify-center p-4"
          >
            <button
              onClick={() => setLightbox(null)}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <motion.img
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              src={lightbox.image_url}
              alt="Wspomnienie"
              className="max-w-full max-h-[80vh] rounded-2xl border border-white/10"
              onClick={(e) => e.stopPropagation()}
            />
            {lightbox.content && (
              <p className="absolute bottom-6 left-0 right-0 text-center text-white/70 text-sm px-6 max-w-xl mx-auto">
                {lightbox.content}
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}