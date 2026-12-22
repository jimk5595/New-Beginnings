import React from 'react';
import OceanicLayout from './OceanicLayout';
import OceanicNav from './OceanicNav';
import OceanicLayoutTopOceanCondit_01 from './OceanicLayoutTopOceanCondit_01';
import OceanicLayoutCenterOceanMap_02 from './OceanicLayoutCenterOceanMap_02';
import OceanicLayoutBottomExtended_03 from './OceanicLayoutBottomExtended_03';
import OceanicSpecialSectionClimat_04 from './OceanicSpecialSectionClimat_04';
import OceanicAiButtonOceanBriefin_05 from './OceanicAiButtonOceanBriefin_05';
import OceanicQwenIsNeverAChat_06 from './OceanicQwenIsNeverAChat_06';
import OceanicPersistentLeftSideba_07 from './OceanicPersistentLeftSideba_07';
import OceanicPremiumDarkThemeDefa_08 from './OceanicPremiumDarkThemeDefa_08';
import OceanicQwenBUsedForQuick_09 from './OceanicQwenBUsedForQuick_09';


const OceanicView: React.FC = () => {
  return (
    <OceanicLayout>
      <OceanicNav />
      <OceanicLayoutTopOceanCondit_01 />
      <OceanicLayoutCenterOceanMap_02 />
      <OceanicLayoutBottomExtended_03 />
      <OceanicSpecialSectionClimat_04 />
      <OceanicAiButtonOceanBriefin_05 />
      <OceanicQwenIsNeverAChat_06 />
      <OceanicPersistentLeftSideba_07 />
      <OceanicPremiumDarkThemeDefa_08 />
      <OceanicQwenBUsedForQuick_09 />
    </OceanicLayout>
  );
};
export default OceanicView;