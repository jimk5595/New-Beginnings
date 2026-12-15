import React from 'react';
import SeismicAndVolcanicLayout from './SeismicAndVolcanicLayout';
import SeismicAndVolcanicNav from './SeismicAndVolcanicNav';
import SeismicAndVolcanicLayoutTopActiv_01 from './SeismicAndVolcanicLayoutTopActiv_01';
import SeismicAndVolcanicLayoutCenterSe_02 from './SeismicAndVolcanicLayoutCenterSe_02';
import SeismicAndVolcanicLayoutRightPan_03 from './SeismicAndVolcanicLayoutRightPan_03';
import SeismicAndVolcanicLayoutBottomVo_04 from './SeismicAndVolcanicLayoutBottomVo_04';





const SeismicAndVolcanicView: React.FC = () => {
  return (
    <SeismicAndVolcanicLayout>
      <SeismicAndVolcanicNav />
      <SeismicAndVolcanicLayoutTopActiv_01 />
      <SeismicAndVolcanicLayoutCenterSe_02 />
      <SeismicAndVolcanicLayoutRightPan_03 />
      <SeismicAndVolcanicLayoutBottomVo_04 />
    </SeismicAndVolcanicLayout>
  );
};
SeismicAndVolcanicView;

SeismicAndVolcanicView;

export default SeismicAndVolcanicView;
