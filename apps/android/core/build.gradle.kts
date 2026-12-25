plugins { id("org.jetbrains.kotlin.jvm") }

java { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

/** Asks every rule the same questions as the website and holds it to the same answers. */
val vectors = tasks.register<JavaExec>("vectors") {
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("com.appledhd.planner.core.VectorsKt")
    args(rootDir.resolve("../spec/vectors.json").path)
}
tasks.named("check") { dependsOn(vectors) }
