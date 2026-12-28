import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, Plus, X } from 'lucide-react';
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { base44 } from '@/api/base44Client';

const avatarEmojis = ['😊', '😎', '🥰', '😇', '🤗', '🦊', '🐱', '🦁', '🐼', '🦋', '🌸', '⭐', '🔥', '💎', '🎭'];
const interestOptions = ['Muzyka', 'Film', 'Sport', 'Podróże', 'Książki', 'Gotowanie', 'Sztuka', 'Gaming', 'Fitness', 'Natura', 'Fotografia', 'Taniec'];

export default function ProfileSetup({ existingProfile, onSave, onCancel }) {
  const [profile, setProfile] = useState({
    display_name: existingProfile?.display_name || '',
    anonymous_name: existingProfile?.anonymous_name || '',
    age: existingProfile?.age || '',
    gender: existingProfile?.gender || '',
    looking_for: existingProfile?.looking_for || [],
    bio: existingProfile?.bio || '',
    photos: existingProfile?.photos || [],
    interests: existingProfile?.interests || [],
    location: existingProfile?.location || '',
    avatar_emoji: existingProfile?.avatar_emoji || '😊',
    current_intent: existingProfile?.current_intent || 'offline',
    is_visible_on_radar: existingProfile?.is_visible_on_radar || false,
  });
  const [uploading, setUploading] = useState(false);

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setProfile(prev => ({ ...prev, photos: [...prev.photos, file_url] }));
    } catch (error) {
      console.error('Upload failed:', error);
    }
    setUploading(false);
  };

  const removePhoto = (index) => {
    setProfile(prev => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== index)
    }));
  };

  const toggleInterest = (interest) => {
    setProfile(prev => ({
      ...prev,
      interests: prev.interests.includes(interest)
        ? prev.interests.filter(i => i !== interest)
        : [...prev.interests, interest]
    }));
  };

  const toggleLookingFor = (gender) => {
    setProfile(prev => ({
      ...prev,
      looking_for: prev.looking_for.includes(gender)
        ? prev.looking_for.filter(g => g !== gender)
        : [...prev.looking_for, gender]
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(profile);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-lg mx-auto p-6"
    >
      <h2 className="font-heading text-3xl text-primary mb-6">
        {existingProfile ? 'Edytuj profil' : 'Stwórz profil'}
      </h2>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Photos */}
        <div>
          <Label className="mb-3 block">Zdjęcia</Label>
          <div className="flex gap-3 flex-wrap">
            {profile.photos.map((photo, index) => (
              <div key={index} className="relative w-24 h-24 rounded-xl overflow-hidden">
                <img src={photo} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removePhoto(index)}
                  className="absolute top-1 right-1 p-1 bg-black/50 rounded-full text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
            {profile.photos.length < 6 && (
              <label className="w-24 h-24 rounded-xl border-2 border-dashed border-primary/30 flex items-center justify-center cursor-pointer hover:border-primary transition-colors">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                {uploading ? (
                  <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full" />
                ) : (
                  <Plus className="w-8 h-8 text-gray-400" />
                )}
              </label>
            )}
          </div>
        </div>

        {/* Avatar emoji */}
        <div>
          <Label className="mb-3 block">Anonimowy awatar (dla radaru)</Label>
          <div className="flex flex-wrap gap-2">
            {avatarEmojis.map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => setProfile(prev => ({ ...prev, avatar_emoji: emoji }))}
                className={`w-12 h-12 text-2xl rounded-xl transition-all ${
                  profile.avatar_emoji === emoji 
                    ? 'bg-primary/20 ring-2 ring-primary' 
                    : 'bg-secondary hover:bg-primary/10'
                }`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Basic info */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="display_name">Imię</Label>
            <Input
              id="display_name"
              value={profile.display_name}
              onChange={(e) => setProfile(prev => ({ ...prev, display_name: e.target.value }))}
              placeholder="Twoje imię"
              required
            />
          </div>
          <div>
            <Label htmlFor="anonymous_name">Pseudonim (radar)</Label>
            <Input
              id="anonymous_name"
              value={profile.anonymous_name}
              onChange={(e) => setProfile(prev => ({ ...prev, anonymous_name: e.target.value }))}
              placeholder="np. Tajemniczy_kot"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="age">Wiek</Label>
            <Input
              id="age"
              type="number"
              min="18"
              max="100"
              value={profile.age}
              onChange={(e) => setProfile(prev => ({ ...prev, age: parseInt(e.target.value) || '' }))}
              required
            />
          </div>
          <div>
            <Label>Płeć</Label>
            <Select
              value={profile.gender}
              onValueChange={(value) => setProfile(prev => ({ ...prev, gender: value }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Wybierz" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="kobieta">Kobieta</SelectItem>
                <SelectItem value="mężczyzna">Mężczyzna</SelectItem>
                <SelectItem value="inna">Inna</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="location">Lokalizacja</Label>
          <Input
            id="location"
            value={profile.location}
            onChange={(e) => setProfile(prev => ({ ...prev, location: e.target.value }))}
            placeholder="np. Warszawa"
          />
        </div>

        {/* Looking for */}
        <div>
          <Label className="mb-3 block">Szukam</Label>
          <div className="flex gap-2">
            {['kobieta', 'mężczyzna', 'inna'].map(gender => (
              <button
                key={gender}
                type="button"
                onClick={() => toggleLookingFor(gender)}
                className={`px-4 py-2 rounded-xl transition-all ${
                  profile.looking_for.includes(gender)
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-foreground hover:bg-primary/10'
                }`}
              >
                {gender.charAt(0).toUpperCase() + gender.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Bio */}
        <div>
          <Label htmlFor="bio">O mnie</Label>
          <Textarea
            id="bio"
            value={profile.bio}
            onChange={(e) => setProfile(prev => ({ ...prev, bio: e.target.value }))}
            placeholder="Napisz coś o sobie..."
            rows={3}
          />
        </div>

        {/* Interests */}
        <div>
          <Label className="mb-3 block">Zainteresowania</Label>
          <div className="flex flex-wrap gap-2">
            {interestOptions.map(interest => (
              <button
                key={interest}
                type="button"
                onClick={() => toggleInterest(interest)}
                className={`px-3 py-1.5 rounded-full text-sm transition-all ${
                  profile.interests.includes(interest)
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-foreground hover:bg-primary/10'
                }`}
              >
                {interest}
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-4">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel} className="flex-1 rounded-xl">
              Anuluj
            </Button>
          )}
          <Button
            type="submit"
            className="flex-1 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {existingProfile ? 'Zapisz zmiany' : 'Stwórz profil'}
          </Button>
        </div>
      </form>
    </motion.div>
  );
}