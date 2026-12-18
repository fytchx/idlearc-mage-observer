plugins {
    id("com.android.application")
}

android {
    namespace = "xyz.arcanacompanion.idlearcobserver"
    compileSdk = 37

    defaultConfig {
        applicationId = "xyz.arcanacompanion.idlearcobserver"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0-s3"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.17.1")
    implementation("androidx.appcompat:appcompat:1.8.0")
    implementation("androidx.core:core:1.19.1")
    implementation("androidx.activity:activity:1.13.0")
}
