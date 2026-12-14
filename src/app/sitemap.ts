import type {MetadataRoute} from 'next';import {getTours} from '@/lib/data';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{const base=process.env.NEXT_PUBLIC_SITE_URL||'http://localhost:3000';const tours=await getTours();return [{url:base,changeFrequency:'weekly',priority:1},...tours.map(t=>({url:`${base}/tours/${t.slug}`,changeFrequency:'weekly' as const,priority:.8}))]}
