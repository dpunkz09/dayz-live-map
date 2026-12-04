import type {Metadata} from 'next';
import 'leaflet/dist/leaflet.css';
import './style.css';
export const metadata:Metadata={title:'jpaworx | LiveMap',description:'Private DayZ server telemetry'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
