import React from 'react';
import PlanetaryExplorerAndStarMapLayout from './PlanetaryExplorerAndStarMapLayout';
import PlanetaryExplorerAndStarMapNav from './PlanetaryExplorerAndStarMapNav';
import PlanetaryExplorerAndStarMapLayou_01 from './PlanetaryExplorerAndStarMapLayou_01';
import PlanetaryExplorerAndStarMapLayou_02 from './PlanetaryExplorerAndStarMapLayou_02';
import PlanetaryExplorerAndStarMapLayou_03 from './PlanetaryExplorerAndStarMapLayou_03';
import PlanetaryExplorerAndStarMapLayou_04 from './PlanetaryExplorerAndStarMapLayou_04';
import PlanetaryExplorerAndStarMapLayou_05 from './PlanetaryExplorerAndStarMapLayou_05';





const PlanetaryExplorerAndStarMapView: React.FC = () => {
  return (
    <PlanetaryExplorerAndStarMapLayout>
      <PlanetaryExplorerAndStarMapNav />
      <PlanetaryExplorerAndStarMapLayou_01 />
      <PlanetaryExplorerAndStarMapLayou_02 />
      <PlanetaryExplorerAndStarMapLayou_03 />
      <PlanetaryExplorerAndStarMapLayou_04 />
      <PlanetaryExplorerAndStarMapLayou_05 />
    </PlanetaryExplorerAndStarMapLayout>
  );
};
PlanetaryExplorerAndStarMapView;

PlanetaryExplorerAndStarMapView;

export default PlanetaryExplorerAndStarMapView;
