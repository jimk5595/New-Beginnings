import React from 'react';
import { SeismicvolcanicLayoutTopActivity_01 } from 'lucide-react';
import SeismicvolcanicLayout from './SeismicvolcanicLayout';
import SeismicvolcanicNav from './SeismicvolcanicNav';
import SeismicvolcanicLayoutTopActivity_01 from './SeismicvolcanicLayoutTopActivity_01';
import SeismicvolcanicLayoutCenterSeism_02 from './SeismicvolcanicLayoutCenterSeism_02';
import SeismicvolcanicLayoutRightPanelL_03 from './SeismicvolcanicLayoutRightPanelL_03';
import SeismicvolcanicLayoutBottomVolca_04 from './SeismicvolcanicLayoutBottomVolca_04';
import SeismicvolcanicPrecursorDetectio_05 from './SeismicvolcanicPrecursorDetectio_05';
import SeismicvolcanicAiButtonSeismicRi_06 from './SeismicvolcanicAiButtonSeismicRi_06';
import SeismicvolcanicQwenBUsedForQuick_08 from './SeismicvolcanicQwenBUsedForQuick_08';






const SeismicvolcanicView: React.FC = () => {
  return (
    <SeismicvolcanicLayout>
      <SeismicvolcanicNav />
      <SeismicvolcanicLayoutTopActivity_01 />
      <SeismicvolcanicLayoutCenterSeism_02 />
      <SeismicvolcanicLayoutRightPanelL_03 />
      <SeismicvolcanicLayoutBottomVolca_04 />
      <SeismicvolcanicPrecursorDetectio_05 />
      <SeismicvolcanicAiButtonSeismicRi_06 />
      <SeismicvolcanicQwenBUsedForQuick_08 />
    </SeismicvolcanicLayout>
  );
};
export default SeismicvolcanicView;