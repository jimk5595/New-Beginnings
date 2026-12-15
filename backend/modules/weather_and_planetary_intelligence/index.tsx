import React from 'react';
import { createRoot } from 'react-dom/client';
import WeatherView from './WeatherView';
import GlobalRealtimeMapView from './GlobalRealtimeMapView';
import OceanicIntelligenceView from './OceanicIntelligenceView';
import SeismicAndVolcanicView from './SeismicAndVolcanicView';
import SpaceWeatherView from './SpaceWeatherView';
import PlanetaryExplorerAndStarMapView from './PlanetaryExplorerAndStarMapView';
import HazardCenterView from './HazardCenterView';
import AiLabAndModelComparisonView from './AiLabAndModelComparisonView';





const views = [
  { id: "weather", name: "Weather", component: WeatherView },
  { id: "global_real_time_map", name: "Global Real-Time Map", component: GlobalRealtimeMapView },
  { id: "oceanic_intelligence", name: "Oceanic Intelligence", component: OceanicIntelligenceView },
  { id: "seismic_and_volcanic", name: "Seismic And Volcanic", component: SeismicAndVolcanicView },
  { id: "space_weather", name: "Space Weather", component: SpaceWeatherView },
  { id: "planetary_explorer_and_star_map", name: "Planetary Explorer And Star Map", component: PlanetaryExplorerAndStarMapView },
  { id: "hazard_center", name: "Hazard Center", component: HazardCenterView },
  { id: "ai_lab_and_model_comparison", name: "Ai Lab And Model Comparison", component: AiLabAndModelComparisonView },
];


class ErrorBoundary extends React.Component<{children:React.ReactNode},{hasError:boolean,error:string}>{constructor(props:any){super(props);this.state={hasError:false,error:""}}static getDerivedStateFromError(e:Error){return{hasError:true,error:e.message}}componentDidCatch(e:Error,i:React.ErrorInfo){console.error("[ErrorBoundary]",e)}render(){if(this.state.hasError)return(<div style={{padding:"16px",margin:"8px",background:"rgba(127,29,29,0.2)",border:"1px solid rgba(239,68,68,0.4)",borderRadius:"8px",color:"#f87171",fontSize:"13px"}}><p style={{fontWeight:600,marginBottom:"4px"}}>Module Module View Error</p><p style={{fontFamily:"monospace",opacity:0.8,fontSize:"11px"}}>{this.state.error}</p><button onClick={()=>this.setState({hasError:false,error:""})} style={{marginTop:"8px",fontSize:"11px",textDecoration:"underline",opacity:0.6,cursor:"pointer",background:"none",border:"none",color:"inherit"}}>Retry</button></div>);return <>{this.props.children}</>;}}

const App: React.FC = () => {
  return (
    <div>
      {views.map(view => (
        <view.component key={view.id} />
      ))}
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<ErrorBoundary><App /></ErrorBoundary>);
