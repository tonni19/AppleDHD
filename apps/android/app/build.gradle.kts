import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

// The same key the first Android app was signed with, so this one takes its place on a phone and finds the planner that is there.
// It is never in the repository; without it a release build simply comes out unsigned.
val signing = Properties().apply { rootDir.resolve("../../android/keystore.properties").takeIf { it.exists() }?.inputStream()?.use(::load) }
val version = rootDir.resolve("VERSION").readText().trim()

android {
    namespace = "com.appledhd.planner"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.appledhd.planner"
        minSdk = 24
        targetSdk = 36
        versionName = version
        // The registration at Google that syncing needs. Without it the app is built without syncing.
        buildConfigField("boolean", "SYNC", rootDir.resolve("../google-app.json").exists().toString())
        versionCode = version.split('.').map(String::toInt).let { (a, b, c) -> a * 10000 + b * 100 + c }
    }
    signingConfigs {
        if (signing.isNotEmpty()) create("release") {
            storeFile = rootDir.resolve("../../android").resolve(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }
    buildTypes {
        // One to try things on: it installs beside the real app and keeps its own planner.
        debug { applicationIdSuffix = ".test"; versionNameSuffix = "-test" }
        release {
            signingConfig = signingConfigs.findByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "keep.pro")
        }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17; isCoreLibraryDesugaringEnabled = true }
    buildFeatures { compose = true; buildConfig = true }
    testOptions { unitTests { isIncludeAndroidResources = true; all { it.maxHeapSize = "2g"; it.maxParallelForks = 3; it.setForkEvery(0); it.systemProperty("robolectric.graphicsMode", "NATIVE"); it.systemProperty("shots", rootDir.resolve("shots").path); System.getProperty("only")?.let { x -> it.systemProperty("only", x) } } } }
    dependenciesInfo { includeInApk = false; includeInBundle = false }
}
// "What is new" reads the changelog of the whole project. A version without an entry does not get built, so nobody sees an empty list.
abstract class Notes : DefaultTask() {
    @get:InputFile abstract val from: RegularFileProperty
    @get:Input abstract val version: Property<String>
    @get:OutputDirectory abstract val out: DirectoryProperty
    @TaskAction fun copy() {
        val text = from.get().asFile.readText()
        check(text.lines().any { it.trim() == "## ${version.get()}" }) { "CHANGELOG.md says nothing about ${version.get()}" }
        out.get().asFile.resolve("raw").apply { mkdirs() }.resolve("changelog.md").writeText(text)
    }
}
val notes = tasks.register<Notes>("notes") { from.set(rootDir.resolve("../../CHANGELOG.md")); version.set(rootDir.resolve("VERSION").readText().trim()) }
androidComponents { onVariants { it.sources.res?.addGeneratedSourceDirectory(notes, Notes::out) } }
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation(project(":core"))
    implementation(platform("androidx.compose:compose-bom:2026.06.00"))
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.core:core-splashscreen:1.2.0")
    // The permission for the app's own folder in Google Drive. Nothing else of Google's is in here.
    implementation("com.google.android.gms:play-services-auth:22.0.0")
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.5")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.18.1")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
