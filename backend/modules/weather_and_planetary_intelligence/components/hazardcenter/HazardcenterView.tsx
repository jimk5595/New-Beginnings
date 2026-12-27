import React from 'react';
import HazardcenterLayout from './HazardcenterLayout';
import HazardcenterNav from './HazardcenterNav';
import HazardcenterLayoutTopActiveThrea_01 from './HazardcenterLayoutTopActiveThrea_01';
import HazardcenterLayoutCenterThreatMa_02 from './HazardcenterLayoutCenterThreatMa_02';
import HazardcenterSectionsActiveTropic_03 from './HazardcenterSectionsActiveTropic_03';
import HazardcenterPersonaPrecursorMoni_04 from './HazardcenterPersonaPrecursorMoni_04';
import HazardcenterAiButtonRegionalRisk_05 from './HazardcenterAiButtonRegionalRisk_05';
import HazardcenterQwenBUsedForQuick_07 from './HazardcenterQwenBUsedForQuick_07';






const HazardcenterView: React.FC = () => {
  return (
    <HazardcenterLayout>
      <HazardcenterNav />
      <HazardcenterLayoutTopActiveThrea_01 />
      <HazardcenterLayoutCenterThreatMa_02 />
      <HazardcenterSectionsActiveTropic_03 />
      <HazardcenterPersonaPrecursorMoni_04 />
      <HazardcenterAiButtonRegionalRisk_05 />
      <HazardcenterQwenBUsedForQuick_07 />
    </HazardcenterLayout>
  );
};
export default HazardcenterView;