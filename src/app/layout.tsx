import './globals.css';import type {Metadata} from 'next';
export const metadata:Metadata={title:'Atlas — путешествия с характером',description:'Авторские путешествия из Ташкента. Откройте новые места вместе с Atlas.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="ru"><body>{children}</body></html>}
