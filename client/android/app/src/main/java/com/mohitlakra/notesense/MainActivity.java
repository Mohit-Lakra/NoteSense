package com.mohitlakra.notesense;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(StudyShare.class);
        super.onCreate(state);
    }
}
