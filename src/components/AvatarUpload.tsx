'use client'

import { useState, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import { Camera, Loader2, Trash2 } from 'lucide-react'

interface AvatarUploadProps {
  userId: string
  currentAvatarUrl?: string | null
  fallbackInitial: string
  onUploaded: (newUrl: string | null) => void
}

export default function AvatarUpload({
  userId,
  currentAvatarUrl,
  fallbackInitial,
  onUploaded,
}: AvatarUploadProps) {
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (JPG, PNG, or WebP).')
      return
    }

    if (file.size > 3 * 1024 * 1024) {
      alert('Image must be smaller than 3 MB.')
      return
    }

    setUploading(true)

    const fileExt = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const filePath = `${userId}/avatar-${Date.now()}.${fileExt}`

    // 1. Upload to Supabase Storage "avatars" bucket
    const { error: uploadError } = await supabase.storage
      .from('avatars')
      .upload(filePath, file, { upsert: true })

    if (uploadError) {
      alert('Upload failed: ' + uploadError.message)
      setUploading(false)
      return
    }

    // 2. Get public URL
    const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(filePath)
    const publicUrl = urlData.publicUrl

    // 3. Save URL to profiles table
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: publicUrl })
      .eq('id', userId)

    if (updateError) {
      alert('Could not save profile picture: ' + updateError.message)
      setUploading(false)
      return
    }

    // Broadcast update so Sidebar refreshes immediately
    window.dispatchEvent(new CustomEvent('avatar-updated', { detail: publicUrl }))
    onUploaded(publicUrl)
    setUploading(false)
  }

  const handleRemove = async () => {
    if (!confirm('Remove your profile picture?')) return
    setUploading(true)

    await supabase
      .from('profiles')
      .update({ avatar_url: null })
      .eq('id', userId)

    window.dispatchEvent(new CustomEvent('avatar-updated', { detail: null }))
    onUploaded(null)
    setUploading(false)
  }

  return (
    <div className="flex items-center gap-4">
      <div className="relative group">
        {currentAvatarUrl ? (
          <img
            src={currentAvatarUrl}
            alt="Profile avatar"
            className="w-20 h-20 rounded-full object-cover border-2 border-[#0A3A2A]/20 shadow-sm"
          />
        ) : (
          <div className="w-20 h-20 rounded-full bg-orange-500 text-white font-extrabold text-2xl flex items-center justify-center shadow-sm">
            {fallbackInitial}
          </div>
        )}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          title="Change profile photo"
          className="absolute bottom-0 right-0 p-2 rounded-full bg-[#0A3A2A] text-white shadow-md hover:bg-[#155A43] transition disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Camera className="w-3.5 h-3.5" />
          )}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="px-3.5 py-1.5 bg-[#0A3A2A] text-white rounded-xl text-xs font-bold hover:bg-[#155A43] transition disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Upload Photo'}
          </button>

          {currentAvatarUrl && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={uploading}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-bold hover:bg-red-100 transition disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remove
            </button>
          )}
        </div>
        <p className="text-[11px] text-gray-500">JPG, PNG, or WebP • Max 3 MB</p>
      </div>
    </div>
  )
}