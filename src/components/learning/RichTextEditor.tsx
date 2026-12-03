'use client';

// The text editor of learning modules. Old content (HTML) opens as it was.
import dynamic from 'next/dynamic';
import 'react-quill/dist/quill.snow.css';
import { Skeleton } from '@/components/ui/Skeleton';

const ReactQuill = dynamic(() => import('react-quill'), { ssr: false, loading: () => <Skeleton className="h-48 w-full" /> });

const MODULES = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline', 'strike'],
    [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
    ['link', 'image', 'blockquote', 'code-block'],
    ['clean'],
  ],
};

export function RichTextEditor({ value, onChange, placeholder }: { value: string; onChange: (html: string) => void; placeholder?: string }) {
  return <ReactQuill theme="snow" value={value} onChange={onChange} modules={MODULES} placeholder={placeholder} />;
}
