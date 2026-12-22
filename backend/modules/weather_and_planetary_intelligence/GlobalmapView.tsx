import React from 'react';
import GlobalmapLayout from './GlobalmapLayout';
import GlobalmapNav from './GlobalmapNav';
import GlobalmapQwenIsNeverAChat_01 from './GlobalmapQwenIsNeverAChat_01';
import GlobalmapPersistentLeftSideba_02 from './GlobalmapPersistentLeftSideba_02';
import GlobalmapPremiumDarkThemeDefa_03 from './GlobalmapPremiumDarkThemeDefa_03';
import GlobalmapQwenBUsedForQuick_04 from './GlobalmapQwenBUsedForQuick_04';


const GlobalmapView: React.FC = () => {
  return (
    <GlobalmapLayout>
      <GlobalmapNav />
      <GlobalmapQwenIsNeverAChat_01 />
      <GlobalmapPersistentLeftSideba_02 />
      <GlobalmapPremiumDarkThemeDefa_03 />
      <GlobalmapQwenBUsedForQuick_04 />
    </GlobalmapLayout>
  );
};
export default GlobalmapView;