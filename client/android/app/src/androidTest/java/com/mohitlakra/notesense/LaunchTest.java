package com.mohitlakra.notesense;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public class LaunchTest {
    @Test public void startsAndAcceptsSharedPdfs() {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        Intent share = new Intent(Intent.ACTION_SEND).setType("application/pdf").setPackage(app.getPackageName());
        ResolveInfo target = app.getPackageManager().resolveActivity(share, 0);
        assertNotNull(target);
        assertEquals(MainActivity.class.getName(), target.activityInfo.name);
        Intent launch = app.getPackageManager().getLaunchIntentForPackage(app.getPackageName());
        assertNotNull(launch);
        android.app.Activity activity = InstrumentationRegistry.getInstrumentation().startActivitySync(launch);
        assertTrue(activity instanceof MainActivity);
        InstrumentationRegistry.getInstrumentation().runOnMainSync(activity::finish);
    }
}
