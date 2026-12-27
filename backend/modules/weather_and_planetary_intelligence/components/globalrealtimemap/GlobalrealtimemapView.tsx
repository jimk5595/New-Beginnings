import React from 'react';
import GlobalrealtimemapLayout from './GlobalrealtimemapLayout';
import GlobalrealtimemapNav from './GlobalrealtimemapNav';
import GlobalrealtimemapLayerTogglesWea_02 from './GlobalrealtimemapLayerTogglesWea_02';
import GlobalrealtimemapLayerTogglesEar_03 from './GlobalrealtimemapLayerTogglesEar_03';
import GlobalrealtimemapLayerTogglesOce_04 from './GlobalrealtimemapLayerTogglesOce_04';
import GlobalrealtimemapLayerTogglesHaz_05 from './GlobalrealtimemapLayerTogglesHaz_05';
import GlobalrealtimemapLayerTogglesSpa_06 from './GlobalrealtimemapLayerTogglesSpa_06';
import GlobalrealtimemapClickBehaviorCl_07 from './GlobalrealtimemapClickBehaviorCl_07';
import GlobalrealtimemapAiButtonExplain_08 from './GlobalrealtimemapAiButtonExplain_08';
import GlobalrealtimemapQwenBUsedForQui_10 from './GlobalrealtimemapQwenBUsedForQui_10';






const GlobalrealtimemapView: React.FC = () => {
  return (
    <GlobalrealtimemapLayout>
      <GlobalrealtimemapNav />
      <GlobalrealtimemapLayerTogglesWea_02 />
      <GlobalrealtimemapLayerTogglesEar_03 />
      <GlobalrealtimemapLayerTogglesOce_04 />
      <GlobalrealtimemapLayerTogglesHaz_05 />
      <GlobalrealtimemapLayerTogglesSpa_06 />
      <GlobalrealtimemapClickBehaviorCl_07 />
      <GlobalrealtimemapAiButtonExplain_08 />
      <GlobalrealtimemapQwenBUsedForQui_10 />
    </GlobalrealtimemapLayout>
  );
};
export default GlobalrealtimemapView;